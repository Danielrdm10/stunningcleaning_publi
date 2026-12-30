package com.faxina.agendamentos.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record RelatorioDiaristaItem(
        Long agendamentoId,
        LocalDate data,
        String cliente,
        String endereco,
        String servico,
        String status,
        BigDecimal valor,
        BigDecimal repasse
) {
}
