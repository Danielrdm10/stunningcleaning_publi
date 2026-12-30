package com.faxina.agendamentos.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RelatorioClienteResponse(
        RelatorioClientePerfil customer,
        LocalDate inicio,
        LocalDate fim,
        List<RelatorioClienteItem> itens,
        long quantidade,
        BigDecimal total,
        List<RelatorioGestorTotal> porServico,
        List<RelatorioGestorTotal> porDiarista,
        boolean incluirEnderecos
) {
}
