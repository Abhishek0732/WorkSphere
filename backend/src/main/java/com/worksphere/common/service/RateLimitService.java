package com.worksphere.common.service;

import com.worksphere.common.exception.TooManyRequestsException;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import lombok.NoArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

/**
 * Shared Redis-backed rate limiter (atomic Lua counter + TTL) with bounded in-memory fallback.
 */
@Slf4j
@Service
@NoArgsConstructor
public class RateLimitService {

    private static final String KEY_PREFIX = "worksphere:rl:";
    private static final int MAX_LOCAL_BUCKETS = 10_000;
    private static final long SWEEP_INTERVAL_MS = 60_000L;

    private static final DefaultRedisScript<Long> ATOMIC_INCREMENT_SCRIPT = new DefaultRedisScript<>(
            "local c = redis.call('INCR', KEYS[1]); "
                    + "if c == 1 or redis.call('TTL', KEYS[1]) == -1 then "
                    + "redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1])); "
                    + "end; "
                    + "return c;",
            Long.class
    );

    private static final class LocalWindow {
        private final Deque<Long> timestamps = new ArrayDeque<>();
        private volatile long windowMs;
        private volatile long lastSeenMs;

        private LocalWindow(long windowMs, long now) {
            this.windowMs = windowMs;
            this.lastSeenMs = now;
        }
    }

    @Autowired(required = false)
    private StringRedisTemplate redisTemplate;

    @Value("${app.redis.enabled:true}")
    private boolean redisEnabled = true;

    private final Map<String, LocalWindow> localWindows = new ConcurrentHashMap<>();
    private final AtomicLong lastSweepMs = new AtomicLong(0L);

    public void enforce(String bucketKey, int maxRequests, Duration window, String errorMessage) {
        if (maxRequests <= 0 || window == null || window.isZero() || window.isNegative()) {
            return;
        }
        if (redisEnabled && redisTemplate != null) {
            try {
                enforceViaRedis(bucketKey, maxRequests, window, errorMessage);
                return;
            } catch (TooManyRequestsException ex) {
                throw ex;
            } catch (Exception ex) {
                log.debug("Redis rate-limit unavailable ({}); falling back to local memory window", ex.getMessage());
            }
        }
        enforceLocally(bucketKey, maxRequests, window.toMillis(), errorMessage);
    }

    private void enforceViaRedis(String bucketKey, int maxRequests, Duration window, String errorMessage) {
        String redisKey = KEY_PREFIX + bucketKey;
        Long count = redisTemplate.execute(
                ATOMIC_INCREMENT_SCRIPT,
                List.of(redisKey),
                String.valueOf(window.toMillis())
        );
        if (count != null && count > maxRequests) {
            throw new TooManyRequestsException(errorMessage);
        }
    }

    private void enforceLocally(String bucketKey, int maxRequests, long windowMs, String errorMessage) {
        long now = System.currentTimeMillis();
        maybeSweepExpiredBuckets(now);

        LocalWindow bucket = localWindows.computeIfAbsent(bucketKey, k -> new LocalWindow(windowMs, now));
        synchronized (bucket) {
            bucket.windowMs = windowMs;
            bucket.lastSeenMs = now;
            while (!bucket.timestamps.isEmpty() && now - bucket.timestamps.peekFirst() > windowMs) {
                bucket.timestamps.pollFirst();
            }
            if (bucket.timestamps.size() >= maxRequests) {
                throw new TooManyRequestsException(errorMessage);
            }
            bucket.timestamps.addLast(now);
        }

        if (localWindows.size() > MAX_LOCAL_BUCKETS) {
            pruneOldestBuckets(localWindows.size() - MAX_LOCAL_BUCKETS);
        }
    }

    private void maybeSweepExpiredBuckets(long now) {
        long prev = lastSweepMs.get();
        if (now - prev < SWEEP_INTERVAL_MS || !lastSweepMs.compareAndSet(prev, now)) {
            return;
        }
        localWindows.entrySet().removeIf(entry -> {
            LocalWindow w = entry.getValue();
            return now - w.lastSeenMs > Math.max(w.windowMs, SWEEP_INTERVAL_MS);
        });
    }

    private void pruneOldestBuckets(int excess) {
        if (excess <= 0) {
            return;
        }
        var iterator = localWindows.entrySet().iterator();
        int removed = 0;
        while (iterator.hasNext() && removed < excess) {
            iterator.next();
            iterator.remove();
            removed++;
        }
    }

    int getLocalBucketCount() {
        return localWindows.size();
    }
}
