package com.faxina.agendamentos.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record RelatorioClienteItem(
        Long agendamentoId,
        LocalDate data,
        String diarista,
        String endereco,
        String servico,
        String status,
        BigDecimal valor
) {
}
