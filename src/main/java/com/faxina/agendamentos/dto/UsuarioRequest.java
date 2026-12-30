package com.faxina.agendamentos.dto;

import com.faxina.agendamentos.domain.Perfil;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record UsuarioRequest(
        @NotBlank String login,
        String senha,
        @NotBlank String nome,
        @NotNull Perfil perfil,
        boolean ativo
) {
}
