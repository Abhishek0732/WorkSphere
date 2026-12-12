package com.worksphere.auth.service;

import com.worksphere.auth.dto.AuthResponse;
import com.worksphere.auth.dto.AuthResult;
import com.worksphere.auth.dto.ChangePasswordRequest;
import com.worksphere.auth.dto.ForgotPasswordRequest;
import com.worksphere.auth.dto.LoginRequest;
import com.worksphere.auth.dto.RegisterRequest;
import com.worksphere.auth.dto.ResendVerificationRequest;
import com.worksphere.auth.dto.ResetPasswordRequest;
import com.worksphere.auth.dto.SessionResponse;
import com.worksphere.auth.dto.UpdateProfileRequest;
import com.worksphere.auth.dto.VerifyEmailRequest;
import com.worksphere.auth.entity.EmailVerificationToken;
import com.worksphere.auth.entity.PasswordResetToken;
import com.worksphere.auth.entity.RefreshToken;
import com.worksphere.auth.repository.EmailVerificationTokenRepository;
import com.worksphere.auth.repository.PasswordResetTokenRepository;
import com.worksphere.auth.repository.RefreshTokenRepository;
import com.worksphere.common.service.EmailService;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.common.exception.UnauthorizedException;
import com.worksphere.security.JwtService;
import com.worksphere.security.UserPrincipal;
import com.worksphere.user.dto.UserResponse;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.enums.UserStatus;
import com.worksphere.user.mapper.UserMapper;
import com.worksphere.user.repository.UserRepository;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private static final int MAX_AVATAR_DATA_URL_LENGTH = 500_000;
    private static final int MAX_AVATAR_HTTP_URL_LENGTH = 2048;
    private static final Duration PASSWORD_RESET_TTL = Duration.ofMinutes(30);
    private static final Duration EMAIL_VERIFICATION_TTL = Duration.ofHours(24);
    private static final Pattern SAFE_DATA_IMAGE_PATTERN =
            Pattern.compile("^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$");

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final TokenHashService tokenHashService;
    private final UserMapper userMapper;

    @Autowired(required = false)
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired(required = false)
    private EmailVerificationTokenRepository emailVerificationTokenRepository;

    @Autowired(required = false)
    private EmailService emailService;

    @Value("${app.auth.expose-dev-reset-token:false}")
    private boolean exposeDevResetToken = false;

    @Value("${app.auth.email-verification-required:true}")
    private boolean emailVerificationRequired = true;

    @Transactional
    public AuthResult register(RegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        User existing = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);

        if (existing != null) {
            if (!emailVerificationRequired || existing.isEmailVerified()) {
                throw new ConflictException("An account with this email already exists");
            }
            existing.setName(request.name().trim());
            existing.setPassword(passwordEncoder.encode(request.password()));
            User updated = userRepository.save(existing);
            String rawVerificationToken = issueVerificationTokenAndSend(updated);
            return new AuthResult(
                    AuthResponse.verificationPending(
                            userMapper.toResponse(updated),
                            exposeDevResetToken ? rawVerificationToken : null
                    ),
                    null
            );
        }

        boolean autoVerified = !emailVerificationRequired;
        User user = User.builder()
                .name(request.name().trim())
                .email(normalizedEmail)
                .password(passwordEncoder.encode(request.password()))
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .emailVerified(autoVerified)
                .emailVerifiedAt(autoVerified ? Instant.now() : null)
                .build();

        User savedUser = userRepository.save(user);
        if (autoVerified) {
            return issueTokensForUser(savedUser);
        }

        String rawVerificationToken = issueVerificationTokenAndSend(savedUser);
        return new AuthResult(
                AuthResponse.verificationPending(
                        userMapper.toResponse(savedUser),
                        exposeDevResetToken ? rawVerificationToken : null
                ),
                null
        );
    }

    @Transactional
    public AuthResult verifyEmail(VerifyEmailRequest request) {
        if (emailVerificationTokenRepository == null) {
            throw new BadRequestException("Email verification is not available");
        }
        String tokenHash = tokenHashService.sha256(request.token().trim());
        EmailVerificationToken token = emailVerificationTokenRepository.findByTokenHashWithUser(tokenHash)
                .orElseThrow(() -> new BadRequestException("Invalid or expired email verification token"));

        if (token.isUsed() || token.isExpired()) {
            throw new BadRequestException("Invalid or expired email verification token");
        }

        User user = token.getUser();
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new UnauthorizedException("User account is not active");
        }

        token.setUsed(true);
        emailVerificationTokenRepository.save(token);

        if (!user.isEmailVerified()) {
            user.setEmailVerified(true);
            user.setEmailVerifiedAt(Instant.now());
            userRepository.save(user);
        }

        return issueTokensForUser(user);
    }

    @Transactional
    public Map<String, String> resendVerification(ResendVerificationRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
        String genericMsg = "If that account is awaiting email verification, a new verification link has been sent.";

        if (user == null || user.getStatus() != UserStatus.ACTIVE || user.isEmailVerified()) {
            return Map.of("message", genericMsg);
        }

        String rawToken = issueVerificationTokenAndSend(user);
        if (exposeDevResetToken && rawToken != null) {
            return Map.of(
                    "message", "Verification email regenerated (dev mode).",
                    "verificationToken", rawToken
            );
        }
        return Map.of("message", genericMsg);
    }

    @Transactional
    public AuthResult login(LoginRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(normalizedEmail, request.password())
        );

        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (emailVerificationRequired && !user.isEmailVerified()) {
            throw new ForbiddenException("Please verify your email address before signing in.");
        }

        return issueTokensForUser(user);
    }

    @Transactional
    public AuthResult refresh(String rawRefreshToken) {
        if (!StringUtils.hasText(rawRefreshToken)) {
            throw new UnauthorizedException("Refresh token is missing");
        }

        String tokenHash = tokenHashService.sha256(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHashWithUser(tokenHash)
                .orElseThrow(() -> new UnauthorizedException("Invalid refresh token"));

        if (existing.isRevoked()) {
            // Token reuse detected; revoke all active refresh tokens for this user.
            refreshTokenRepository.revokeAllByUserId(existing.getUser().getId());
            throw new UnauthorizedException("Refresh token has been revoked");
        }

        if (existing.isExpired()) {
            existing.setRevoked(true);
            refreshTokenRepository.save(existing);
            throw new UnauthorizedException("Refresh token has expired");
        }

        User user = existing.getUser();
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new UnauthorizedException("User account is not active");
        }

        existing.setRevoked(true);
        refreshTokenRepository.save(existing);

        return issueTokensForUser(user);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (!StringUtils.hasText(rawRefreshToken)) {
            return;
        }
        String tokenHash = tokenHashService.sha256(rawRefreshToken);
        refreshTokenRepository.findByTokenHashWithUser(tokenHash).ifPresent(token -> {
            if (!token.isRevoked()) {
                token.setRevoked(true);
                refreshTokenRepository.save(token);
            }
        });
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return userMapper.toResponse(user);
    }

    @Transactional
    public UserResponse updateProfile(UUID userId, UpdateProfileRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        user.setName(request.name().trim());

        if (Boolean.TRUE.equals(request.removeAvatar())) {
            user.setAvatarUrl(null);
        } else if (request.avatarUrl() != null) {
            user.setAvatarUrl(validateAndNormalizeAvatarUrl(request.avatarUrl()));
        }

        return userMapper.toResponse(userRepository.save(user));
    }

    private String validateAndNormalizeAvatarUrl(String rawAvatarUrl) {
        String trimmed = rawAvatarUrl.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.startsWith("data:")) {
            if (trimmed.length() > MAX_AVATAR_DATA_URL_LENGTH || !SAFE_DATA_IMAGE_PATTERN.matcher(trimmed).matches()) {
                throw new BadRequestException("Avatar image must be a PNG, JPEG, WebP, or GIF under 350 KB");
            }
            return trimmed;
        }
        if (trimmed.length() <= MAX_AVATAR_HTTP_URL_LENGTH && trimmed.startsWith("https://")) {
            return trimmed;
        }
        throw new BadRequestException("Avatar URL must use HTTPS or be a valid raster image under 350 KB");
    }

    @Transactional
    public void changePassword(UUID userId, ChangePasswordRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPassword())) {
            throw new BadRequestException("Current password is incorrect");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPassword())) {
            throw new BadRequestException("New password must be different from your current password");
        }
        user.setPassword(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        refreshTokenRepository.revokeAllByUserId(user.getId());
    }

    @Transactional
    public Map<String, String> requestPasswordReset(ForgotPasswordRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
        if (user == null || user.getStatus() != UserStatus.ACTIVE || passwordResetTokenRepository == null) {
            return Map.of(
                    "message",
                    "If an account with that email exists, password reset instructions have been generated."
            );
        }

        passwordResetTokenRepository.invalidateAllByUserId(user.getId());

        String rawToken = tokenHashService.generateOpaqueToken();
        PasswordResetToken resetToken = PasswordResetToken.builder()
                .user(user)
                .tokenHash(tokenHashService.sha256(rawToken))
                .expiresAt(Instant.now().plus(PASSWORD_RESET_TTL))
                .used(false)
                .build();
        passwordResetTokenRepository.save(resetToken);

        if (emailService != null) {
            emailService.sendPasswordResetEmail(user.getEmail(), user.getName(), rawToken);
        }

        log.info("Password reset requested for user {} (token issued)", normalizedEmail);
        if (exposeDevResetToken) {
            return Map.of(
                    "message", "Password reset token generated (dev mode).",
                    "resetToken", rawToken
            );
        }
        return Map.of(
                "message",
                "If an account with that email exists, password reset instructions have been generated."
        );
    }

    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        if (passwordResetTokenRepository == null) {
            throw new BadRequestException("Password reset is not available");
        }
        String tokenHash = tokenHashService.sha256(request.token().trim());
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHashWithUser(tokenHash)
                .orElseThrow(() -> new BadRequestException("Invalid or expired password reset token"));

        if (resetToken.isUsed() || resetToken.isExpired()) {
            throw new BadRequestException("Invalid or expired password reset token");
        }

        User user = resetToken.getUser();
        user.setPassword(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        resetToken.setUsed(true);
        passwordResetTokenRepository.save(resetToken);
        refreshTokenRepository.revokeAllByUserId(user.getId());
    }

    @Transactional(readOnly = true)
    public List<SessionResponse> listActiveSessions(UUID userId, String currentRawRefreshToken) {
        String currentHash = StringUtils.hasText(currentRawRefreshToken)
                ? tokenHashService.sha256(currentRawRefreshToken)
                : null;
        return refreshTokenRepository
                .findAllByUserIdAndRevokedFalseAndExpiresAtAfterOrderByCreatedAtDesc(userId, Instant.now())
                .stream()
                .map(token -> new SessionResponse(
                        token.getId(),
                        currentHash != null && currentHash.equals(token.getTokenHash()),
                        token.getCreatedAt(),
                        token.getExpiresAt()
                ))
                .toList();
    }

    @Transactional
    public void revokeSession(UUID userId, UUID sessionId) {
        RefreshToken token = refreshTokenRepository.findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Session not found"));
        if (!token.isRevoked()) {
            token.setRevoked(true);
            refreshTokenRepository.save(token);
        }
    }

    @Transactional
    public void revokeOtherSessions(UUID userId, String currentRawRefreshToken) {
        String currentHash = StringUtils.hasText(currentRawRefreshToken)
                ? tokenHashService.sha256(currentRawRefreshToken)
                : null;
        List<RefreshToken> active = refreshTokenRepository
                .findAllByUserIdAndRevokedFalseAndExpiresAtAfterOrderByCreatedAtDesc(userId, Instant.now());
        for (RefreshToken token : active) {
            if (currentHash == null || !currentHash.equals(token.getTokenHash())) {
                token.setRevoked(true);
            }
        }
        refreshTokenRepository.saveAll(active);
    }

    private AuthResult issueTokensForUser(User user) {
        UserPrincipal principal = UserPrincipal.from(user);
        String accessToken = jwtService.generateAccessToken(principal);
        String rawRefreshToken = tokenHashService.generateOpaqueToken();

        RefreshToken refreshToken = RefreshToken.builder()
                .user(user)
                .tokenHash(tokenHashService.sha256(rawRefreshToken))
                .expiresAt(Instant.now().plusMillis(jwtService.getRefreshTokenExpirationMs()))
                .revoked(false)
                .build();
        refreshTokenRepository.save(refreshToken);

        AuthResponse response = AuthResponse.of(
                accessToken,
                jwtService.getAccessTokenExpirationMs(),
                userMapper.toResponse(user)
        );
        return new AuthResult(response, rawRefreshToken);
    }

    private String issueVerificationTokenAndSend(User user) {
        String rawToken = tokenHashService.generateOpaqueToken();
        if (emailVerificationTokenRepository != null) {
            emailVerificationTokenRepository.invalidateAllByUserId(user.getId());
            EmailVerificationToken entity = EmailVerificationToken.builder()
                    .user(user)
                    .tokenHash(tokenHashService.sha256(rawToken))
                    .expiresAt(Instant.now().plus(EMAIL_VERIFICATION_TTL))
                    .used(false)
                    .build();
            emailVerificationTokenRepository.save(entity);
        }
        if (emailService != null) {
            emailService.sendVerificationEmail(user.getEmail(), user.getName(), rawToken);
        }
        return rawToken;
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
