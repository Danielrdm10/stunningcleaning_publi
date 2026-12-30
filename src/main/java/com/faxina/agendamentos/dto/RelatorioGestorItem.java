package com.faxina.agendamentos.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record RelatorioGestorItem(
        Long agendamentoId,
        LocalDate data,
        String cliente,
        String diarista,
        String endereco,
        String servico,
        String status,
        BigDecimal valor
) {
}
