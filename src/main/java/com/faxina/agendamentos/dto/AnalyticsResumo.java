package com.faxina.agendamentos.dto;

import java.math.BigDecimal;

public record AnalyticsResumo(
        long totalAgendamentos,
        long agendamentosMes,
        BigDecimal receitaTotal,
        BigDecimal receitaMes,
        BigDecimal ticketMedio,
        long clientesAtivos,
        long semAtribuicao,
        double taxaCancelamento,
        double variacaoMensal
) {
}
