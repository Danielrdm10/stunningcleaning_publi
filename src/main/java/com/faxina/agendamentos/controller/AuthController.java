package com.faxina.agendamentos.controller;

import com.faxina.agendamentos.dto.AuthResponse;
import com.faxina.agendamentos.dto.LoginRequest;
import com.faxina.agendamentos.service.AuthService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;
    private final String adminEmail;

    public AuthController(AuthService authService, @Value("${app.admin.email}") String adminEmail) {
        this.authService = authService;
        this.adminEmail = adminEmail;
    }

    @GetMapping("/status")
    public Map<String, String> status() {
        return Map.of("status", "ok", "adminEmail", adminEmail);
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

}
