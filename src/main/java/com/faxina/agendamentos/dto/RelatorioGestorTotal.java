package com.faxina.agendamentos.dto;

import java.math.BigDecimal;

/** One line of a management breakdown: a name, how many services it covers, and what they add up to. */
public record RelatorioGestorTotal(
        String rotulo,
        long quantidade,
        BigDecimal total
) {
}
