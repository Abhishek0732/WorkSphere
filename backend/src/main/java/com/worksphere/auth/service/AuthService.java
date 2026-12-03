package com.worksphere.auth.service;

import com.worksphere.auth.dto.AuthResponse;
import com.worksphere.auth.dto.AuthResult;
import com.worksphere.auth.dto.ChangePasswordRequest;
import com.worksphere.auth.dto.LoginRequest;
import com.worksphere.auth.dto.RegisterRequest;
import com.worksphere.auth.dto.UpdateProfileRequest;
import com.worksphere.auth.entity.RefreshToken;
import com.worksphere.auth.repository.RefreshTokenRepository;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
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

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final int MAX_AVATAR_DATA_URL_LENGTH = 500_000;
    private static final int MAX_AVATAR_HTTP_URL_LENGTH = 2048;
    private static final Pattern SAFE_DATA_IMAGE_PATTERN =
            Pattern.compile("^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$");

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final TokenHashService tokenHashService;
    private final UserMapper userMapper;

    @Transactional
    public AuthResult register(RegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("An account with this email already exists");
        }

        User user = User.builder()
                .name(request.name().trim())
                .email(normalizedEmail)
                .password(passwordEncoder.encode(request.password()))
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .build();

        User savedUser = userRepository.save(user);
        return issueTokensForUser(savedUser);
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
        if (trimmed.length() <= MAX_AVATAR_HTTP_URL_LENGTH
                && (trimmed.startsWith("https://") || trimmed.startsWith("http://"))) {
            return trimmed;
        }
        throw new BadRequestException("Invalid avatar URL format");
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

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
