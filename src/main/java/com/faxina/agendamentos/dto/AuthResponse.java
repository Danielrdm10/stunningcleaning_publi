package com.faxina.agendamentos.dto;

import com.faxina.agendamentos.domain.Perfil;

public record AuthResponse(String token, String tipo, Long usuarioId, String nome, String email, Perfil perfil) {
}
