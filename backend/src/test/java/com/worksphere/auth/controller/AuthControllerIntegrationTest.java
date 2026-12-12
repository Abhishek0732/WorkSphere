package com.worksphere.auth.controller;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.worksphere.auth.dto.LoginRequest;
import com.worksphere.auth.dto.RegisterRequest;
import com.worksphere.auth.dto.ResendVerificationRequest;
import com.worksphere.auth.dto.VerifyEmailRequest;
import com.worksphere.auth.repository.EmailVerificationTokenRepository;
import com.worksphere.auth.repository.RefreshTokenRepository;
import com.worksphere.common.service.EmailService;
import com.worksphere.user.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private EmailVerificationTokenRepository emailVerificationTokenRepository;

    @MockitoSpyBean
    private EmailService emailService;

    @BeforeEach
    void cleanDatabase() {
        emailVerificationTokenRepository.deleteAll();
        refreshTokenRepository.deleteAll();
        userRepository.deleteAll();
    }

    private MvcResult registerAndVerify(String name, String email, String password) throws Exception {
        RegisterRequest request = new RegisterRequest(name, email, password);

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.verificationRequired").value(true))
                .andExpect(jsonPath("$.data.accessToken").value(nullValue()));

        ArgumentCaptor<String> tokenCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce())
                .sendVerificationEmail(eq(email.toLowerCase()), eq(name), tokenCaptor.capture());
        List<String> captured = tokenCaptor.getAllValues();
        String verificationToken = captured.get(captured.size() - 1);

        return mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(verificationToken))))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE,
                        containsString(AuthController.REFRESH_COOKIE_NAME + "=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(jsonPath("$.data.accessToken", notNullValue()))
                .andReturn();
    }

    @Test
    void register_requiresVerificationAndBlocksUnverifiedLoginUntilVerified() throws Exception {
        RegisterRequest request = new RegisterRequest("Alice Smith", "alice@worksphere.io", "SecurePass123");

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.verificationRequired").value(true))
                .andExpect(jsonPath("$.data.accessToken").value(nullValue()))
                .andExpect(jsonPath("$.data.user.email").value("alice@worksphere.io"))
                .andExpect(jsonPath("$.data.user.emailVerified").value(false));

        // Unverified login must be rejected with 403
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("alice@worksphere.io", "SecurePass123"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        // Capture emailed token, verify, and confirm login + token reuse rejection
        ArgumentCaptor<String> tokenCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailService).sendVerificationEmail(eq("alice@worksphere.io"), eq("Alice Smith"), tokenCaptor.capture());
        String rawVerifyToken = tokenCaptor.getValue();

        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(rawVerifyToken))))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(jsonPath("$.data.accessToken", notNullValue()))
                .andExpect(jsonPath("$.data.user.emailVerified").value(true));

        // Reusing a verification token must fail
        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(rawVerifyToken))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void register_duplicateVerifiedEmailFailsWithConflict() throws Exception {
        registerAndVerify("Alice Smith", "alice@worksphere.io", "SecurePass123");

        RegisterRequest request = new RegisterRequest("Alice Smith", "alice@worksphere.io", "SecurePass123");
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void resendVerification_reissuesTokenForUnverifiedUser() throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new RegisterRequest("Eva Unverified", "eva@worksphere.io", "SecurePass123"))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/auth/resend-verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ResendVerificationRequest("eva@worksphere.io"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(emailService, org.mockito.Mockito.times(2))
                .sendVerificationEmail(eq("eva@worksphere.io"), eq("Eva Unverified"), captor.capture());

        String firstToken = captor.getAllValues().get(0);
        String latestToken = captor.getAllValues().get(1);

        // Old token invalidated
        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(firstToken))))
                .andExpect(status().isBadRequest());

        // Latest token succeeds
        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(latestToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.emailVerified").value(true));
    }

    @Test
    void register_invalidPayloadReturnsValidationErrors() throws Exception {
        RegisterRequest invalid = new RegisterRequest("", "not-an-email", "short");

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalid)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.validationErrors.name", notNullValue()))
                .andExpect(jsonPath("$.validationErrors.email", notNullValue()))
                .andExpect(jsonPath("$.validationErrors.password", notNullValue()));
    }

    @Test
    void login_validAndInvalidCredentials() throws Exception {
        registerAndVerify("Bob Jones", "bob@worksphere.io", "SecretPass123");

        LoginRequest validLogin = new LoginRequest("bob@worksphere.io", "SecretPass123");
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validLogin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken", notNullValue()));

        LoginRequest invalidLogin = new LoginRequest("bob@worksphere.io", "WrongPassword");
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidLogin)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void me_requiresAuthenticationAndReturnsCurrentUser() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        MvcResult result = registerAndVerify("Carol Lee", "carol@worksphere.io", "SecretPass123");
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        String accessToken = json.at("/data/accessToken").asText();

        mockMvc.perform(get("/api/v1/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("carol@worksphere.io"))
                .andExpect(jsonPath("$.data.name").value("Carol Lee"));
    }

    @Test
    void refreshAndLogout_rotateAndRevokeTokens() throws Exception {
        MvcResult verifyResult = registerAndVerify("Dan Kim", "dan@worksphere.io", "SecretPass123");
        Cookie refreshCookie = verifyResult.getResponse().getCookie(AuthController.REFRESH_COOKIE_NAME);

        MvcResult refreshResult = mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(refreshCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken", notNullValue()))
                .andReturn();

        Cookie rotatedCookie = refreshResult.getResponse().getCookie(AuthController.REFRESH_COOKIE_NAME);

        mockMvc.perform(post("/api/v1/auth/logout")
                        .cookie(rotatedCookie))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(rotatedCookie))
                .andExpect(status().isUnauthorized());

        // Json-body refresh tokens must not bypass HttpOnly cookie enforcement
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"arbitrary-body-token\"}"))
                .andExpect(status().isUnauthorized());
    }
}
