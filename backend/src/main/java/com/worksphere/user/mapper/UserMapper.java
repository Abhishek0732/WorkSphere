package com.worksphere.user.mapper;

import com.worksphere.user.dto.UserResponse;
import com.worksphere.user.entity.User;
import org.springframework.stereotype.Component;

@Component
public class UserMapper {

    public UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getStatus(),
                user.isEmailVerified(),
                user.getAvatarUrl(),
                user.getCreatedAt()
        );
    }
}
