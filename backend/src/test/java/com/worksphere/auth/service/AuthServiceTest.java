package com.worksphere.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.worksphere.auth.dto.AuthResult;
import com.worksphere.auth.dto.ChangePasswordRequest;
import com.worksphere.auth.dto.ForgotPasswordRequest;
import com.worksphere.auth.dto.LoginRequest;
import com.worksphere.auth.dto.RegisterRequest;
import com.worksphere.auth.dto.ResetPasswordRequest;
import com.worksphere.auth.dto.SessionResponse;
import com.worksphere.auth.dto.UpdateProfileRequest;
import com.worksphere.auth.entity.PasswordResetToken;
import com.worksphere.auth.entity.RefreshToken;
import com.worksphere.auth.repository.PasswordResetTokenRepository;
import com.worksphere.auth.repository.RefreshTokenRepository;
import java.util.List;
import java.util.Map;
import org.springframework.test.util.ReflectionTestUtils;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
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
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private JwtService jwtService;
    @Mock
    private TokenHashService tokenHashService;
    @Mock
    private PasswordResetTokenRepository passwordResetTokenRepository;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository,
                refreshTokenRepository,
                passwordEncoder,
                authenticationManager,
                jwtService,
                tokenHashService,
                new UserMapper()
        );
        ReflectionTestUtils.setField(authService, "passwordResetTokenRepository", passwordResetTokenRepository);
        ReflectionTestUtils.setField(authService, "exposeDevResetToken", true);
    }

    @Test
    void register_createsUserAndIssuesHashedRefreshToken() {
        UUID userId = UUID.randomUUID();
        RegisterRequest request = new RegisterRequest("Alice Dev", "Alice@Example.com", "Password123!");

        when(userRepository.existsByEmailIgnoreCase("alice@example.com")).thenReturn(false);
        when(passwordEncoder.encode("Password123!")).thenReturn("encoded-pass");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(userId);
            u.setCreatedAt(Instant.now());
            return u;
        });
        when(jwtService.generateAccessToken(any(UserPrincipal.class))).thenReturn("access-jwt");
        when(jwtService.getAccessTokenExpirationMs()).thenReturn(900_000L);
        when(jwtService.getRefreshTokenExpirationMs()).thenReturn(604_800_000L);
        when(tokenHashService.generateOpaqueToken()).thenReturn("raw-refresh-token");
        when(tokenHashService.sha256("raw-refresh-token")).thenReturn("hashed-refresh-token");

        AuthResult result = authService.register(request);

        assertThat(result.response().accessToken()).isEqualTo("access-jwt");
        assertThat(result.response().user().email()).isEqualTo("alice@example.com");
        assertThat(result.response().user().role()).isEqualTo(Role.TEAM_MEMBER);
        assertThat(result.refreshToken()).isEqualTo("raw-refresh-token");

        ArgumentCaptor<RefreshToken> tokenCaptor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(tokenCaptor.capture());
        assertThat(tokenCaptor.getValue().getTokenHash()).isEqualTo("hashed-refresh-token");
        assertThat(tokenCaptor.getValue().isRevoked()).isFalse();
    }

    @Test
    void register_throwsConflictWhenEmailAlreadyExists() {
        RegisterRequest request = new RegisterRequest("Alice", "alice@example.com", "Password123!");
        when(userRepository.existsByEmailIgnoreCase("alice@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("already exists");
    }

    @Test
    void login_throwsBadCredentialsOnInvalidPassword() {
        LoginRequest request = new LoginRequest("alice@example.com", "wrong");
        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenThrow(new BadCredentialsException("Bad credentials"));

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void login_returnsTokensForValidCredentials() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .name("Alice")
                .email("alice@example.com")
                .password("encoded")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .createdAt(Instant.now())
                .build();
        UserPrincipal principal = UserPrincipal.from(user);
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        when(authenticationManager.authenticate(any(Authentication.class))).thenReturn(auth);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(jwtService.generateAccessToken(any(UserPrincipal.class))).thenReturn("access-jwt");
        when(jwtService.getAccessTokenExpirationMs()).thenReturn(900_000L);
        when(jwtService.getRefreshTokenExpirationMs()).thenReturn(604_800_000L);
        when(tokenHashService.generateOpaqueToken()).thenReturn("raw-refresh");
        when(tokenHashService.sha256("raw-refresh")).thenReturn("hashed-refresh");

        AuthResult result = authService.login(new LoginRequest("Alice@Example.com", "Password123!"));

        assertThat(result.response().accessToken()).isEqualTo("access-jwt");
        assertThat(result.refreshToken()).isEqualTo("raw-refresh");
    }

    @Test
    void refresh_revokesAllUserTokensWhenReusedTokenPresented() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).email("alice@example.com").status(UserStatus.ACTIVE).build();
        RefreshToken revokedToken = RefreshToken.builder()
                .id(UUID.randomUUID())
                .user(user)
                .tokenHash("reused-hash")
                .expiresAt(Instant.now().plusSeconds(3600))
                .revoked(true)
                .build();

        when(tokenHashService.sha256("reused-raw")).thenReturn("reused-hash");
        when(refreshTokenRepository.findByTokenHashWithUser("reused-hash"))
                .thenReturn(Optional.of(revokedToken));

        assertThatThrownBy(() -> authService.refresh("reused-raw"))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessageContaining("revoked");

        verify(refreshTokenRepository).revokeAllByUserId(userId);
    }

    @Test
    void updateProfile_trimsAndPersistsDisplayName() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .name("Old Name")
                .email("alice@example.com")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .createdAt(Instant.now())
                .build();

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        UserResponse updated = authService.updateProfile(userId, new UpdateProfileRequest("  Abhishek Verma  "));

        assertThat(updated.name()).isEqualTo("Abhishek Verma");
        verify(userRepository).save(user);
    }

    @Test
    void changePassword_validatesCurrentPasswordAndEncodesNewPassword() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .name("Alice")
                .email("alice@example.com")
                .password("encoded-old")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .build();

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrong-pass", "encoded-old")).thenReturn(false);

        assertThatThrownBy(() -> authService.changePassword(userId, new ChangePasswordRequest("wrong-pass", "NewPassword123!")))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Current password is incorrect");

        when(passwordEncoder.matches("OldPassword123!", "encoded-old")).thenReturn(true);
        when(passwordEncoder.matches("NewPassword123!", "encoded-old")).thenReturn(false);
        when(passwordEncoder.encode("NewPassword123!")).thenReturn("encoded-new");

        authService.changePassword(userId, new ChangePasswordRequest("OldPassword123!", "NewPassword123!"));

        assertThat(user.getPassword()).isEqualTo("encoded-new");
        verify(userRepository).save(user);
    }

    @Test
    void updateProfile_savesValidAvatarAndRejectsUnsafeSvgAvatar() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .name("Alice")
                .email("alice@example.com")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .build();

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        String pngDataUrl = "data:image/png;base64,iVBORw0KGgo=";
        UserResponse updated = authService.updateProfile(userId, new UpdateProfileRequest("Alice", pngDataUrl, false));
        assertThat(updated.avatarUrl()).isEqualTo(pngDataUrl);

        UserResponse cleared = authService.updateProfile(userId, new UpdateProfileRequest("Alice", null, true));
        assertThat(cleared.avatarUrl()).isNull();

        assertThatThrownBy(() -> authService.updateProfile(
                userId, new UpdateProfileRequest("Alice", "data:image/svg+xml;base64,PHN2Zz4=", false)))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Avatar image must be a PNG, JPEG, WebP, or GIF");
    }

    @Test
    void forgotAndResetPassword_updatesPasswordAndRevokesRefreshTokens() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .name("Alice")
                .email("alice@example.com")
                .password("old-hash")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .build();

        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(tokenHashService.generateOpaqueToken()).thenReturn("raw-reset-token");
        when(tokenHashService.sha256("raw-reset-token")).thenReturn("hashed-reset-token");

        Map<String, String> res = authService.requestPasswordReset(new ForgotPasswordRequest("alice@example.com"));
        assertThat(res.get("resetToken")).isEqualTo("raw-reset-token");
        verify(passwordResetTokenRepository).invalidateAllByUserId(userId);
        verify(passwordResetTokenRepository).save(any(PasswordResetToken.class));

        PasswordResetToken stored = PasswordResetToken.builder()
                .id(UUID.randomUUID())
                .user(user)
                .tokenHash("hashed-reset-token")
                .expiresAt(Instant.now().plusSeconds(600))
                .used(false)
                .build();
        when(passwordResetTokenRepository.findByTokenHashWithUser("hashed-reset-token")).thenReturn(Optional.of(stored));
        when(passwordEncoder.encode("NewSecure123!")).thenReturn("new-hash");

        authService.resetPassword(new ResetPasswordRequest("raw-reset-token", "NewSecure123!"));

        assertThat(user.getPassword()).isEqualTo("new-hash");
        assertThat(stored.isUsed()).isTrue();
        verify(refreshTokenRepository).revokeAllByUserId(userId);
    }

    @Test
    void listActiveSessions_marksCurrentDeviceViaCookieHash() {
        UUID userId = UUID.randomUUID();
        RefreshToken current = RefreshToken.builder()
                .id(UUID.randomUUID())
                .tokenHash("current-hash")
                .createdAt(Instant.now().minusSeconds(100))
                .expiresAt(Instant.now().plusSeconds(1000))
                .revoked(false)
                .build();
        RefreshToken other = RefreshToken.builder()
                .id(UUID.randomUUID())
                .tokenHash("other-hash")
                .createdAt(Instant.now().minusSeconds(200))
                .expiresAt(Instant.now().plusSeconds(1000))
                .revoked(false)
                .build();

        when(tokenHashService.sha256("raw-cookie")).thenReturn("current-hash");
        when(refreshTokenRepository.findAllByUserIdAndRevokedFalseAndExpiresAtAfterOrderByCreatedAtDesc(
                any(UUID.class), any(Instant.class)))
                .thenReturn(List.of(current, other));

        List<SessionResponse> sessions = authService.listActiveSessions(userId, "raw-cookie");

        assertThat(sessions).hasSize(2);
        assertThat(sessions.get(0).current()).isTrue();
        assertThat(sessions.get(1).current()).isFalse();
    }
}
