package com.worksphere.auth.dto;

/**
 * Internal service result carrying both the public response DTO and the raw refresh token
 * so the controller can place the refresh token in an HttpOnly cookie.
 */
public record AuthResult(
        AuthResponse response,
        String refreshToken
) {
}
