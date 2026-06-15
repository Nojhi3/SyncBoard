package com.syncboard.backend.service;

import com.syncboard.backend.dto.AuthResponse;
import com.syncboard.backend.dto.GuestRequest;
import com.syncboard.backend.dto.LoginRequest;
import com.syncboard.backend.dto.SignupRequest;
import com.syncboard.backend.model.User;
import com.syncboard.backend.repository.UserRepository;
import com.syncboard.backend.security.JwtProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Random;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtProvider jwtProvider;
    private final Random random = new Random();

    public void register(SignupRequest request) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new RuntimeException("Email already registered!");
        }

        User user = User.builder()
                .username(request.getUsername())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .isGuest(false)
                .build();

        userRepository.save(user);
    }

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new RuntimeException("Invalid credentials"));

        if (user.isGuest() || !passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new RuntimeException("Invalid credentials");
        }

        String token = jwtProvider.generateToken(user.getId(), user.getUsername(), user.getEmail(), false);

        return AuthResponse.builder()
                .token(token)
                .username(user.getUsername())
                .userId(user.getId())
                .isGuest(false)
                .build();
    }

    public AuthResponse guestLogin(GuestRequest request) {
        String username = request.getUsername();
        if (username == null || username.trim().isEmpty()) {
            username = "Guest_" + (1000 + random.nextInt(9000));
        } else {
            username = username.trim() + "_" + (1000 + random.nextInt(9000));
        }

        User user = User.builder()
                .username(username)
                .isGuest(true)
                .build();

        User savedUser = userRepository.save(user);
        String token = jwtProvider.generateToken(savedUser.getId(), savedUser.getUsername(), null, true);

        return AuthResponse.builder()
                .token(token)
                .username(savedUser.getUsername())
                .userId(savedUser.getId())
                .isGuest(true)
                .build();
    }

    public User findById(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }
}
