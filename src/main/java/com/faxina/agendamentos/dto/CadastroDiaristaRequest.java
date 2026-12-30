package com.faxina.agendamentos.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record CadastroDiaristaRequest(
        @NotBlank String nome,
        String login,
        @Email String email,
        String senha,
        String telefone,
        String documento,
        @Valid EnderecoOpcionalRequest endereco
) {
}
