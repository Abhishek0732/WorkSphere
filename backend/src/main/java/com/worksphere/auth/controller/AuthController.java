package com.worksphere.auth.controller;

import com.worksphere.auth.dto.AuthResponse;
import com.worksphere.auth.dto.AuthResult;
import com.worksphere.auth.dto.ChangePasswordRequest;
import com.worksphere.auth.dto.ForgotPasswordRequest;
import com.worksphere.auth.dto.LoginRequest;
import com.worksphere.auth.dto.RegisterRequest;
import com.worksphere.auth.dto.ResetPasswordRequest;
import com.worksphere.auth.dto.SessionResponse;
import com.worksphere.auth.dto.UpdateProfileRequest;
import com.worksphere.auth.service.AuthService;
import com.worksphere.common.dto.ApiResponse;
import com.worksphere.common.service.RateLimitService;
import com.worksphere.security.JwtService;
import com.worksphere.security.SecurityUtils;
import com.worksphere.user.dto.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    public static final String REFRESH_COOKIE_NAME = "worksphere_refresh_token";
    private static final String REFRESH_COOKIE_PATH = "/api/v1/auth";

    private final AuthService authService;
    private final JwtService jwtService;

    @Autowired(required = false)
    private RateLimitService rateLimitService;

    @Value("${app.cookie.secure:false}")
    private boolean cookieSecure;

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest httpRequest) {
        enforceAuthRateLimit(
                "auth:register:" + extractClientIp(httpRequest),
                10,
                Duration.ofMinutes(1),
                "Too many registration attempts. Please try again shortly."
        );
        AuthResult result = authService.register(request);
        ResponseCookie cookie = buildRefreshCookie(result.refreshToken(),
                Duration.ofMillis(jwtService.getRefreshTokenExpirationMs()));

        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(ApiResponse.ok("Registration successful", result.response()));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest) {
        String ip = extractClientIp(httpRequest);
        String emailKey = request.email().trim().toLowerCase(Locale.ROOT);
        enforceAuthRateLimit(
                "auth:login:ip:" + ip,
                15,
                Duration.ofMinutes(1),
                "Too many login attempts from this network. Please wait a minute."
        );
        enforceAuthRateLimit(
                "auth:login:email:" + emailKey,
                10,
                Duration.ofMinutes(1),
                "Too many login attempts for this account. Please wait a minute."
        );
        AuthResult result = authService.login(request);
        ResponseCookie cookie = buildRefreshCookie(result.refreshToken(),
                Duration.ofMillis(jwtService.getRefreshTokenExpirationMs()));

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(ApiResponse.ok("Login successful", result.response()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(
            @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String cookieToken) {
        String rawToken = resolveCookieRefreshToken(cookieToken);
        AuthResult result = authService.refresh(rawToken);
        ResponseCookie cookie = buildRefreshCookie(result.refreshToken(),
                Duration.ofMillis(jwtService.getRefreshTokenExpirationMs()));

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(ApiResponse.ok("Token refreshed", result.response()));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(
            @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String cookieToken) {
        String rawToken = resolveCookieRefreshToken(cookieToken);
        authService.logout(rawToken);
        ResponseCookie clearedCookie = buildRefreshCookie("", Duration.ZERO);

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearedCookie.toString())
                .body(ApiResponse.ok("Logged out successfully"));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserResponse>> me() {
        UserResponse currentUser = authService.getCurrentUser(SecurityUtils.getCurrentUserId());
        return ResponseEntity.ok(ApiResponse.ok(currentUser));
    }

    @PutMapping("/me")
    public ResponseEntity<ApiResponse<UserResponse>> updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        UserResponse updated = authService.updateProfile(SecurityUtils.getCurrentUserId(), request);
        return ResponseEntity.ok(ApiResponse.ok("Profile updated successfully", updated));
    }

    @PutMapping("/password")
    public ResponseEntity<ApiResponse<Void>> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        authService.changePassword(SecurityUtils.getCurrentUserId(), request);
        return ResponseEntity.ok(ApiResponse.ok("Password updated successfully"));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse<Map<String, String>>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request,
            HttpServletRequest httpRequest) {
        String ip = extractClientIp(httpRequest);
        String emailKey = request.email().trim().toLowerCase(Locale.ROOT);
        enforceAuthRateLimit(
                "auth:forgot:ip:" + ip,
                5,
                Duration.ofMinutes(5),
                "Too many password reset requests. Please try again later."
        );
        enforceAuthRateLimit(
                "auth:forgot:email:" + emailKey,
                5,
                Duration.ofMinutes(5),
                "Too many password reset requests for this email. Please try again later."
        );
        Map<String, String> payload = authService.requestPasswordReset(request);
        return ResponseEntity.ok(ApiResponse.ok(payload.getOrDefault("message", "Reset link processed"), payload));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse<Void>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.ok(ApiResponse.ok("Password has been reset successfully. Please sign in again."));
    }

    @GetMapping("/sessions")
    public ResponseEntity<ApiResponse<List<SessionResponse>>> listSessions(
            @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String cookieToken) {
        List<SessionResponse> sessions = authService.listActiveSessions(
                SecurityUtils.getCurrentUserId(),
                cookieToken
        );
        return ResponseEntity.ok(ApiResponse.ok(sessions));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<ApiResponse<Void>> revokeSession(@PathVariable UUID sessionId) {
        authService.revokeSession(SecurityUtils.getCurrentUserId(), sessionId);
        return ResponseEntity.ok(ApiResponse.ok("Session revoked"));
    }

    @DeleteMapping("/sessions")
    public ResponseEntity<ApiResponse<Void>> revokeOtherSessions(
            @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String cookieToken) {
        authService.revokeOtherSessions(SecurityUtils.getCurrentUserId(), cookieToken);
        return ResponseEntity.ok(ApiResponse.ok("All other sessions signed out"));
    }

    private String resolveCookieRefreshToken(String cookieToken) {
        return StringUtils.hasText(cookieToken) ? cookieToken : null;
    }

    private void enforceAuthRateLimit(String bucketKey, int maxRequests, Duration window, String message) {
        if (rateLimitService != null) {
            rateLimitService.enforce(bucketKey, maxRequests, window, message);
        }
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (StringUtils.hasText(forwarded)) {
            int commaIdx = forwarded.indexOf(',');
            return (commaIdx > 0 ? forwarded.substring(0, commaIdx) : forwarded).trim();
        }
        return StringUtils.hasText(request.getRemoteAddr()) ? request.getRemoteAddr() : "unknown";
    }

    private ResponseCookie buildRefreshCookie(String token, Duration maxAge) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, token)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Lax")
                .path(REFRESH_COOKIE_PATH)
                .maxAge(maxAge)
                .build();
    }
}
