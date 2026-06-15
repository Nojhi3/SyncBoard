package com.syncboard.backend.security;

import lombok.AllArgsConstructor;
import lombok.Getter;

import java.util.UUID;

@Getter
@AllArgsConstructor
public class CustomUserDetails {
    private final UUID id;
    private final String username;
    private final String email;
    private final boolean isGuest;
}
