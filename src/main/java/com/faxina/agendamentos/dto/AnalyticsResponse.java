package com.faxina.agendamentos.dto;

import java.util.List;

public record AnalyticsResponse(
        AnalyticsResumo resumo,
        List<AnalyticsSerie> porMes,
        List<AnalyticsSerie> porStatus,
        List<AnalyticsSerie> porServico,
        List<AnalyticsSerie> porDiarista,
        List<AnalyticsSerie> porDiaSemana,
        List<AnalyticsSerie> topClientes
) {
}
