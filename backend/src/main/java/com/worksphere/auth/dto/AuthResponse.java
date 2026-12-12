package com.worksphere.auth.dto;

import com.worksphere.user.dto.UserResponse;

public record AuthResponse(
        String accessToken,
        String tokenType,
        long expiresInMs,
        boolean verificationRequired,
        String devVerificationToken,
        UserResponse user
) {

    public static AuthResponse of(String accessToken, long expiresInMs, UserResponse user) {
        return new AuthResponse(accessToken, "Bearer", expiresInMs, false, null, user);
    }

    public static AuthResponse verificationPending(UserResponse user, String devVerificationToken) {
        return new AuthResponse(null, null, 0L, true, devVerificationToken, user);
    }
}
