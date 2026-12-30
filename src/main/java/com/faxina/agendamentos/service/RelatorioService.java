package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Agendamento;
import com.faxina.agendamentos.domain.Cliente;
import com.faxina.agendamentos.domain.Diarista;
import com.faxina.agendamentos.domain.Endereco;
import com.faxina.agendamentos.domain.Perfil;
import com.faxina.agendamentos.domain.StatusAgendamento;
import com.faxina.agendamentos.dto.RelatorioClienteItem;
import com.faxina.agendamentos.dto.RelatorioClientePerfil;
import com.faxina.agendamentos.dto.RelatorioClienteResponse;
import com.faxina.agendamentos.dto.RelatorioDiaristaItem;
import com.faxina.agendamentos.dto.RelatorioDiaristaPerfil;
import com.faxina.agendamentos.dto.RelatorioDiaristaResponse;
import com.faxina.agendamentos.dto.RelatorioGestorItem;
import com.faxina.agendamentos.dto.RelatorioGestorResponse;
import com.faxina.agendamentos.dto.RelatorioGestorTotal;
import com.faxina.agendamentos.dto.RelatorioOpcoes;
import com.faxina.agendamentos.exception.BusinessException;
import com.faxina.agendamentos.exception.ResourceNotFoundException;
import com.faxina.agendamentos.repository.AgendamentoRepository;
import com.faxina.agendamentos.repository.ClienteRepository;
import com.faxina.agendamentos.repository.DiaristaRepository;
import com.faxina.agendamentos.security.UsuarioDetails;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Stream;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

@Service
public class RelatorioService {

    /** Share of the service price passed on to the employee when the report does not say otherwise. */
    public static final BigDecimal PERCENTUAL_PADRAO = new BigDecimal("70");

    private final AgendamentoRepository agendamentoRepository;
    private final DiaristaRepository diaristaRepository;
    private final ClienteRepository clienteRepository;

    public RelatorioService(
            AgendamentoRepository agendamentoRepository,
            DiaristaRepository diaristaRepository,
            ClienteRepository clienteRepository
    ) {
        this.agendamentoRepository = agendamentoRepository;
        this.diaristaRepository = diaristaRepository;
        this.clienteRepository = clienteRepository;
    }

    public RelatorioDiaristaResponse gerar(
            Long diaristaId,
            LocalDate inicio,
            LocalDate fim,
            RelatorioOpcoes opcoes,
            Authentication authentication
    ) {
        validarPeriodo(inicio, fim);

        Perfil perfil = ((UsuarioDetails) authentication.getPrincipal()).getUsuario().getPerfil();
        Diarista diarista = resolverDiarista(diaristaId, perfil, authentication.getName());
        BigDecimal percentualAplicado = resolverPercentual(opcoes.percentual(), perfil);
        // Deductions and credits are decisions about what the company pays out, so only an administrator makes them.
        boolean admin = perfil == Perfil.ADMIN;
        BigDecimal custoFixo = admin ? resolverValorFixo(opcoes.custoFixo(), "fixed cost") : BigDecimal.ZERO;
        String descricaoCusto = custoFixo.signum() == 0 ? null : texto(opcoes.descricaoCusto());
        BigDecimal creditoFixo = admin ? resolverValorFixo(opcoes.creditoFixo(), "fixed credit") : BigDecimal.ZERO;
        String descricaoCredito = creditoFixo.signum() == 0 ? null : texto(opcoes.descricaoCredito());

        List<Agendamento> agendamentos = agendamentoRepository
                .findByDiaristaIdAndDataHoraGreaterThanEqualAndDataHoraLessThanOrderByDataHoraAsc(
                        diarista.getId(),
                        inicio.atStartOfDay(),
                        fim.plusDays(1).atStartOfDay()
                )
                .stream()
                .filter(agendamento -> agendamento.getStatus() != StatusAgendamento.CANCELADO)
                .toList();

        List<RelatorioDiaristaItem> itens = new ArrayList<>();
        BigDecimal totalBruto = BigDecimal.ZERO;
        BigDecimal totalRepasse = BigDecimal.ZERO;
        for (Agendamento agendamento : agendamentos) {
            BigDecimal valor = valor(agendamento);
            BigDecimal repasse = repasse(valor, percentualAplicado);
            itens.add(new RelatorioDiaristaItem(
                    agendamento.getId(),
                    // The report settles what was done on each day; the hour of the visit is not part of it.
                    agendamento.getDataHora().toLocalDate(),
                    agendamento.getCliente().getUsuario().getNome(),
                    opcoes.incluirEnderecos() ? endereco(agendamento.getEndereco()) : null,
                    servico(agendamento),
                    agendamento.getStatus().name(),
                    valor,
                    repasse
            ));
            // Totals add up the rounded rows, so the printed column adds up to the printed total.
            totalBruto = totalBruto.add(valor);
            totalRepasse = totalRepasse.add(repasse);
        }

        return new RelatorioDiaristaResponse(
                perfilDe(diarista),
                inicio,
                fim,
                percentualAplicado,
                itens,
                itens.size(),
                totalBruto.setScale(2, RoundingMode.HALF_UP),
                totalRepasse.setScale(2, RoundingMode.HALF_UP),
                custoFixo,
                descricaoCusto,
                creditoFixo,
                descricaoCredito,
                totalRepasse.subtract(custoFixo).add(creditoFixo).setScale(2, RoundingMode.HALF_UP),
                opcoes.incluirEnderecos()
        );
    }

    /** Everything performed in the period, across the whole team, for whoever runs the company. */
    public RelatorioGestorResponse gerarGestor(LocalDate inicio, LocalDate fim, boolean incluirEnderecos) {
        validarPeriodo(inicio, fim);

        List<Agendamento> agendamentos = agendamentoRepository
                .findByDataHoraGreaterThanEqualAndDataHoraLessThanOrderByDataHoraAsc(
                        inicio.atStartOfDay(),
                        fim.plusDays(1).atStartOfDay()
                )
                .stream()
                .filter(agendamento -> agendamento.getStatus() != StatusAgendamento.CANCELADO)
                .toList();

        List<RelatorioGestorItem> itens = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        for (Agendamento agendamento : agendamentos) {
            BigDecimal valor = valor(agendamento);
            itens.add(new RelatorioGestorItem(
                    agendamento.getId(),
                    agendamento.getDataHora().toLocalDate(),
                    agendamento.getCliente().getUsuario().getNome(),
                    nomeDiarista(agendamento.getDiarista()),
                    incluirEnderecos ? endereco(agendamento.getEndereco()) : null,
                    servico(agendamento),
                    agendamento.getStatus().name(),
                    valor
            ));
            total = total.add(valor);
        }

        return new RelatorioGestorResponse(
                inicio,
                fim,
                itens,
                itens.size(),
                total.setScale(2, RoundingMode.HALF_UP),
                agrupar(agendamentos, agendamento -> nomeDiarista(agendamento.getDiarista())),
                agrupar(agendamentos, this::servico),
                incluirEnderecos
        );
    }

    /** Every service one customer received in the period, and what it was billed. */
    public RelatorioClienteResponse gerarCliente(
            Long clienteId,
            LocalDate inicio,
            LocalDate fim,
            boolean incluirEnderecos
    ) {
        validarPeriodo(inicio, fim);
        if (clienteId == null) {
            throw new BusinessException("Select a customer for the report");
        }
        Cliente cliente = clienteRepository.findById(clienteId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));

        List<Agendamento> agendamentos = agendamentoRepository
                .findByClienteIdAndDataHoraGreaterThanEqualAndDataHoraLessThanOrderByDataHoraAsc(
                        cliente.getId(),
                        inicio.atStartOfDay(),
                        fim.plusDays(1).atStartOfDay()
                )
                .stream()
                .filter(agendamento -> agendamento.getStatus() != StatusAgendamento.CANCELADO)
                .toList();

        List<RelatorioClienteItem> itens = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        for (Agendamento agendamento : agendamentos) {
            BigDecimal valor = valor(agendamento);
            itens.add(new RelatorioClienteItem(
                    agendamento.getId(),
                    agendamento.getDataHora().toLocalDate(),
                    nomeDiarista(agendamento.getDiarista()),
                    incluirEnderecos ? endereco(agendamento.getEndereco()) : null,
                    servico(agendamento),
                    agendamento.getStatus().name(),
                    valor
            ));
            total = total.add(valor);
        }

        // The latest booking says how the customer is served now, not how they started.
        String recorrencia = agendamentos.stream()
                .map(Agendamento::getRecorrencia)
                .filter(valor -> valor != null)
                .reduce((anterior, seguinte) -> seguinte)
                .map(Enum::name)
                .orElse(null);

        return new RelatorioClienteResponse(
                new RelatorioClientePerfil(
                        cliente.getId(),
                        cliente.getUsuario() == null ? null : cliente.getUsuario().getNome(),
                        cliente.getUsuario() == null ? null : cliente.getUsuario().getEmail(),
                        cliente.getTelefone(),
                        endereco(cliente.getEndereco()),
                        recorrencia
                ),
                inicio,
                fim,
                itens,
                itens.size(),
                total.setScale(2, RoundingMode.HALF_UP),
                agrupar(agendamentos, this::servico),
                agrupar(agendamentos, agendamento -> nomeDiarista(agendamento.getDiarista())),
                incluirEnderecos
        );
    }

    /** Breakdown lines, heaviest first, so the sheet opens with where the money came from. */
    private List<RelatorioGestorTotal> agrupar(List<Agendamento> agendamentos, Function<Agendamento, String> chave) {
        Map<String, RelatorioGestorTotal> acumulado = new LinkedHashMap<>();
        for (Agendamento agendamento : agendamentos) {
            String rotulo = chave.apply(agendamento);
            RelatorioGestorTotal atual = acumulado.get(rotulo);
            acumulado.put(rotulo, atual == null
                    ? new RelatorioGestorTotal(rotulo, 1, valor(agendamento))
                    : new RelatorioGestorTotal(
                            rotulo, atual.quantidade() + 1, atual.total().add(valor(agendamento))));
        }
        return acumulado.values().stream()
                .sorted(Comparator.comparing(RelatorioGestorTotal::total).reversed())
                .toList();
    }

    private void validarPeriodo(LocalDate inicio, LocalDate fim) {
        if (inicio == null || fim == null) {
            throw new BusinessException("Start and end dates are required");
        }
        if (fim.isBefore(inicio)) {
            throw new BusinessException("The end date cannot be before the start date");
        }
    }

    /** Employees are pinned to their own report; only administrators may pick someone else. */
    private Diarista resolverDiarista(Long diaristaId, Perfil perfil, String email) {
        if (perfil == Perfil.DIARISTA) {
            return diaristaRepository.findByUsuarioEmail(email)
                    .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        }
        if (diaristaId == null) {
            throw new BusinessException("Select an employee for the report");
        }
        return diaristaRepository.findById(diaristaId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
    }

    /** Only administrators may change the share; anyone else always gets the standard one. */
    private BigDecimal resolverPercentual(BigDecimal percentual, Perfil perfil) {
        if (perfil != Perfil.ADMIN || percentual == null) {
            return PERCENTUAL_PADRAO;
        }
        if (percentual.compareTo(BigDecimal.ZERO) < 0 || percentual.compareTo(new BigDecimal("100")) > 0) {
            throw new BusinessException("The percentage must be between 0 and 100");
        }
        return percentual.stripTrailingZeros().scale() < 0
                ? percentual.setScale(0, RoundingMode.HALF_UP)
                : percentual;
    }

    private BigDecimal resolverValorFixo(BigDecimal valor, String nome) {
        if (valor == null) {
            return BigDecimal.ZERO;
        }
        if (valor.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException("The " + nome + " cannot be negative");
        }
        return valor.setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal valor(Agendamento agendamento) {
        return agendamento.getValor() == null
                ? BigDecimal.ZERO
                : agendamento.getValor().setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal repasse(BigDecimal valor, BigDecimal percentual) {
        return valor.multiply(percentual)
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
    }

    private String servico(Agendamento agendamento) {
        String servico = texto(agendamento.getServico());
        return servico == null ? "-" : servico;
    }

    private String nomeDiarista(Diarista diarista) {
        if (diarista == null) {
            return "Unassigned";
        }
        String nome = texto(diarista.getNome());
        return nome == null ? "Employee " + diarista.getId() : nome;
    }

    private String texto(String valor) {
        return valor == null || valor.isBlank() ? null : valor.trim();
    }

    private RelatorioDiaristaPerfil perfilDe(Diarista diarista) {
        return new RelatorioDiaristaPerfil(
                diarista.getId(),
                diarista.getNome(),
                diarista.getUsuario() == null ? null : diarista.getUsuario().getEmail(),
                diarista.getTelefone(),
                diarista.getDocumento(),
                endereco(diarista.getEndereco()),
                diarista.getUsuario() == null || diarista.getUsuario().isAtivo()
        );
    }

    private String endereco(Endereco endereco) {
        if (endereco == null) {
            return null;
        }
        // ZIP code closes the address, as it does on a US envelope.
        String texto = Stream.of(
                        endereco.getStreet1(),
                        endereco.getStreet2(),
                        endereco.getCity(),
                        endereco.getState(),
                        endereco.getCountry(),
                        endereco.getZipCode()
                )
                .filter(parte -> parte != null && !parte.isBlank())
                .reduce((a, b) -> a + ", " + b)
                .orElse("");
        return texto.isBlank() ? null : texto;
    }
}
