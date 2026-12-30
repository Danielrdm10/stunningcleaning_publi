package com.faxina.agendamentos.dto;

public record RelatorioDiaristaPerfil(
        Long id,
        String nome,
        String login,
        String telefone,
        String documento,
        String endereco,
        boolean ativo
) {
}
