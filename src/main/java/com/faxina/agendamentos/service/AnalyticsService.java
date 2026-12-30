package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Agendamento;
import com.faxina.agendamentos.domain.StatusAgendamento;
import com.faxina.agendamentos.dto.AnalyticsResponse;
import com.faxina.agendamentos.dto.AnalyticsResumo;
import com.faxina.agendamentos.dto.AnalyticsSerie;
import com.faxina.agendamentos.repository.AgendamentoRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import org.springframework.stereotype.Service;

@Service
public class AnalyticsService {

    private static final int MESES_NO_HISTORICO = 12;
    private static final int LIMITE_TOP_CLIENTES = 8;

    private final AgendamentoRepository agendamentoRepository;

    public AnalyticsService(AgendamentoRepository agendamentoRepository) {
        this.agendamentoRepository = agendamentoRepository;
    }

    public AnalyticsResponse gerar() {
        List<Agendamento> agendamentos = agendamentoRepository.findAll();
        return new AnalyticsResponse(
                resumo(agendamentos),
                porMes(agendamentos),
                porStatus(agendamentos),
                agrupar(agendamentos, item -> nome(item.getServico())),
                agrupar(agendamentos, this::nomeDiarista),
                porDiaSemana(agendamentos),
                topClientes(agendamentos)
        );
    }

    private AnalyticsResumo resumo(List<Agendamento> agendamentos) {
        YearMonth mesAtual = YearMonth.now();
        YearMonth mesAnterior = mesAtual.minusMonths(1);

        long total = agendamentos.size();
        long cancelados = agendamentos.stream().filter(this::cancelado).count();
        long noMes = agendamentos.stream().filter(item -> mesDe(item).equals(mesAtual)).count();
        long noMesAnterior = agendamentos.stream().filter(item -> mesDe(item).equals(mesAnterior)).count();
        long semAtribuicao = agendamentos.stream().filter(item -> item.getDiarista() == null).count();

        BigDecimal receitaTotal = receita(agendamentos.stream().filter(item -> !cancelado(item)).toList());
        BigDecimal receitaMes = receita(agendamentos.stream()
                .filter(item -> !cancelado(item) && mesDe(item).equals(mesAtual))
                .toList());
        long faturaveis = agendamentos.stream().filter(item -> !cancelado(item)).count();

        long clientesAtivos = agendamentos.stream()
                .filter(item -> !mesDe(item).isBefore(mesAtual.minusMonths(2)))
                .map(item -> item.getCliente().getId())
                .distinct()
                .count();

        return new AnalyticsResumo(
                total,
                noMes,
                receitaTotal,
                receitaMes,
                faturaveis == 0 ? BigDecimal.ZERO : receitaTotal.divide(BigDecimal.valueOf(faturaveis), 2, RoundingMode.HALF_UP),
                clientesAtivos,
                semAtribuicao,
                percentual(cancelados, total),
                percentualVariacao(noMes, noMesAnterior)
        );
    }

    private List<AnalyticsSerie> porMes(List<Agendamento> agendamentos) {
        Map<YearMonth, List<Agendamento>> porMes = new LinkedHashMap<>();
        YearMonth inicio = YearMonth.now().minusMonths(MESES_NO_HISTORICO - 1L);
        for (int index = 0; index < MESES_NO_HISTORICO; index += 1) {
            porMes.put(inicio.plusMonths(index), new ArrayList<>());
        }
        for (Agendamento agendamento : agendamentos) {
            List<Agendamento> bucket = porMes.get(mesDe(agendamento));
            if (bucket != null) {
                bucket.add(agendamento);
            }
        }

        return porMes.entrySet().stream()
                .map(entry -> new AnalyticsSerie(
                        rotuloMes(entry.getKey()),
                        entry.getValue().size(),
                        receita(entry.getValue().stream().filter(item -> !cancelado(item)).toList())
                ))
                .toList();
    }

    private List<AnalyticsSerie> porStatus(List<Agendamento> agendamentos) {
        List<AnalyticsSerie> series = new ArrayList<>();
        for (StatusAgendamento status : StatusAgendamento.values()) {
            List<Agendamento> doStatus = agendamentos.stream()
                    .filter(item -> item.getStatus() == status)
                    .toList();
            series.add(new AnalyticsSerie(status.name(), doStatus.size(), receita(doStatus)));
        }
        return series;
    }

    private List<AnalyticsSerie> porDiaSemana(List<Agendamento> agendamentos) {
        Map<Integer, List<Agendamento>> porDia = new LinkedHashMap<>();
        for (int dia = 1; dia <= 7; dia += 1) {
            porDia.put(dia, new ArrayList<>());
        }
        for (Agendamento agendamento : agendamentos) {
            porDia.get(agendamento.getDataHora().getDayOfWeek().getValue()).add(agendamento);
        }

        return porDia.entrySet().stream()
                .map(entry -> new AnalyticsSerie(
                        java.time.DayOfWeek.of(entry.getKey()).getDisplayName(TextStyle.SHORT, Locale.ENGLISH),
                        entry.getValue().size(),
                        receita(entry.getValue().stream().filter(item -> !cancelado(item)).toList())
                ))
                .toList();
    }

    private List<AnalyticsSerie> topClientes(List<Agendamento> agendamentos) {
        return agrupar(agendamentos, item -> nome(item.getCliente().getUsuario().getNome())).stream()
                .limit(LIMITE_TOP_CLIENTES)
                .toList();
    }

    private List<AnalyticsSerie> agrupar(List<Agendamento> agendamentos, Function<Agendamento, String> chave) {
        Map<String, List<Agendamento>> grupos = new LinkedHashMap<>();
        for (Agendamento agendamento : agendamentos) {
            grupos.computeIfAbsent(chave.apply(agendamento), ignored -> new ArrayList<>()).add(agendamento);
        }

        return grupos.entrySet().stream()
                .map(entry -> new AnalyticsSerie(
                        entry.getKey(),
                        entry.getValue().size(),
                        receita(entry.getValue().stream().filter(item -> !cancelado(item)).toList())
                ))
                .sorted(Comparator.comparingLong(AnalyticsSerie::quantidade).reversed())
                .toList();
    }

    private BigDecimal receita(List<Agendamento> agendamentos) {
        return agendamentos.stream()
                .map(item -> item.getValor() == null ? BigDecimal.ZERO : item.getValor())
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
    }

    private boolean cancelado(Agendamento agendamento) {
        return agendamento.getStatus() == StatusAgendamento.CANCELADO;
    }

    private YearMonth mesDe(Agendamento agendamento) {
        return YearMonth.from(agendamento.getDataHora());
    }

    private String nomeDiarista(Agendamento agendamento) {
        return agendamento.getDiarista() == null
                ? "Unassigned"
                : nome(agendamento.getDiarista().getNome());
    }

    private String nome(String valor) {
        return valor == null || valor.isBlank() ? "Not informed" : valor;
    }

    private String rotuloMes(YearMonth mes) {
        return mes.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH)
                + (mes.getYear() == LocalDate.now().getYear() ? "" : "/" + (mes.getYear() % 100));
    }

    private double percentual(long parte, long total) {
        return total == 0 ? 0 : Math.round(parte * 1000.0 / total) / 10.0;
    }

    private double percentualVariacao(long atual, long anterior) {
        if (anterior == 0) {
            return atual == 0 ? 0 : 100.0;
        }
        return Math.round((atual - anterior) * 1000.0 / anterior) / 10.0;
    }
}
