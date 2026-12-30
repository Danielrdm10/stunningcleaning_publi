package com.faxina.agendamentos.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CadastroClienteRequest(
        @NotBlank String nome,
        @Email String email,
        String senha,
        @NotBlank String telefone,
        @Valid @NotNull EnderecoRequest endereco,
        @Size(max = 1000) String observacoes
) {
}
