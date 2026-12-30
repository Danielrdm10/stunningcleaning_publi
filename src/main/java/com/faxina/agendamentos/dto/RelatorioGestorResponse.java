package com.faxina.agendamentos.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RelatorioGestorResponse(
        LocalDate inicio,
        LocalDate fim,
        List<RelatorioGestorItem> itens,
        long quantidade,
        BigDecimal total,
        List<RelatorioGestorTotal> porDiarista,
        List<RelatorioGestorTotal> porServico,
        boolean incluirEnderecos
) {
}
