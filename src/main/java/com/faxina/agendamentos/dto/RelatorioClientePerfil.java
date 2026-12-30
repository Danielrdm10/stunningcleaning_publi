package com.faxina.agendamentos.dto;

/** Who the customer report is about; the recurrence is that of their latest booking in the period. */
public record RelatorioClientePerfil(
        Long id,
        String nome,
        String email,
        String telefone,
        String endereco,
        String recorrencia
) {
}
