package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Agendamento;
import com.faxina.agendamentos.domain.Cliente;
import com.faxina.agendamentos.domain.Diarista;
import com.faxina.agendamentos.domain.Perfil;
import com.faxina.agendamentos.domain.Recorrencia;
import com.faxina.agendamentos.domain.StatusAgendamento;
import com.faxina.agendamentos.dto.AgendamentoContagens;
import com.faxina.agendamentos.dto.AgendamentoRequest;
import com.faxina.agendamentos.exception.BusinessException;
import com.faxina.agendamentos.exception.ResourceNotFoundException;
import com.faxina.agendamentos.repository.AgendamentoRepository;
import com.faxina.agendamentos.repository.ClienteRepository;
import com.faxina.agendamentos.repository.DiaristaRepository;
import com.faxina.agendamentos.security.UsuarioDetails;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AgendamentoService {

    /** Employees see the current day plus the two following days. */
    private static final int JANELA_DIAS_DIARISTA = 3;

    private final AgendamentoRepository agendamentoRepository;
    private final ClienteRepository clienteRepository;
    private final DiaristaRepository diaristaRepository;
    private final MapperService mapperService;

    public AgendamentoService(
            AgendamentoRepository agendamentoRepository,
            ClienteRepository clienteRepository,
            DiaristaRepository diaristaRepository,
            MapperService mapperService
    ) {
        this.agendamentoRepository = agendamentoRepository;
        this.clienteRepository = clienteRepository;
        this.diaristaRepository = diaristaRepository;
        this.mapperService = mapperService;
    }

    /**
     * The schedule desk sees every booking, which is far too many to send at once, so the screen
     * asks for a period ({@code inicio} inclusive, {@code fim} exclusive). Without one the whole
     * table is returned as before, for any client that still relies on it. Customers and employees
     * already get a small list and ignore the period.
     */
    public List<Agendamento> listar(Authentication authentication, LocalDateTime inicio, LocalDateTime fim) {
        Perfil perfil = perfil(authentication);
        String email = email(authentication);
        if (perfil == Perfil.ADMIN || perfil == Perfil.ASSISTENTE_VIRTUAL) {
            if (inicio == null && fim == null) {
                return agendamentoRepository.findAll();
            }
            if (inicio == null || fim == null || !fim.isAfter(inicio)) {
                throw new BusinessException("Give both start and end, with end after start");
            }
            return agendamentoRepository.findByDataHoraGreaterThanEqualAndDataHoraLessThanOrderByDataHoraAsc(inicio, fim);
        }
        if (perfil == Perfil.CLIENTE) {
            return agendamentoRepository.findByClienteUsuarioEmail(email);
        }
        return ocultarTelefoneDoCliente(
                agendamentoRepository.findByDiaristaUsuarioEmailAndDataHoraGreaterThanEqualAndDataHoraLessThan(
                        email,
                        inicioJanelaDiarista(),
                        fimJanelaDiarista()
                ));
    }

    /** Read path for a single booking, so the same fields are withheld as in the list. */
    public Agendamento buscarParaLeitura(Long id, Authentication authentication) {
        Agendamento agendamento = buscar(id, authentication);
        if (perfil(authentication) == Perfil.DIARISTA) {
            ocultarTelefoneDoCliente(List.of(agendamento));
        }
        return agendamento;
    }

    /**
     * Employees have no business with customer phone numbers, so they never leave the API.
     *
     * <p>Only ever called from read paths. Those run without a surrounding transaction and
     * open-in-view is off, so these entities are detached and clearing the field shapes the
     * response only. Never call this from a write path, where the change would be flushed.
     */
    private List<Agendamento> ocultarTelefoneDoCliente(List<Agendamento> agendamentos) {
        agendamentos.stream()
                .map(Agendamento::getCliente)
                .filter(cliente -> cliente != null)
                .forEach(cliente -> cliente.setTelefone(null));
        return agendamentos;
    }

    public Agendamento buscar(Long id, Authentication authentication) {
        Agendamento agendamento = agendamentoRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found"));
        validarAcesso(agendamento, authentication);
        return agendamento;
    }

    @Transactional
    public Agendamento criar(AgendamentoRequest request, Authentication authentication) {
        Cliente cliente = resolverCliente(request, authentication);
        validarDataHora(request, perfil(authentication));

        Agendamento agendamento = new Agendamento();
        agendamento.setCliente(cliente);
        agendamento.setDiarista(resolverDiarista(request.diaristaId()));
        agendamento.setServico(request.servico().trim());
        agendamento.setValor(request.valor());
        agendamento.setEndereco(mapperService.toEndereco(request.endereco()));
        agendamento.setDataHora(request.dataHora());
        agendamento.setObservacoes(observacoesIniciais(request.observacoes(), cliente));
        agendamento.setGrupoAgendamentoId(resolverGrupoAgendamento(request.grupoAgendamentoId()));
        agendamento.setRecorrencia(request.recorrencia() == null ? Recorrencia.UNICO : request.recorrencia());
        return agendamentoRepository.save(agendamento);
    }

    @Transactional
    public Agendamento atualizar(Long id, AgendamentoRequest request, Authentication authentication) {
        Agendamento agendamento = buscar(id, authentication);
        Perfil perfil = perfil(authentication);
        if (perfil == Perfil.CLIENTE && agendamento.getStatus() != StatusAgendamento.SOLICITADO) {
            throw new BusinessException("Customers can only change requested bookings");
        }

        validarDataHora(request, perfil);

        if (perfil == Perfil.ADMIN && request.clienteId() != null) {
            agendamento.setCliente(clienteRepository.findById(request.clienteId())
                    .orElseThrow(() -> new ResourceNotFoundException("Customer not found")));
        }
        agendamento.setServico(request.servico().trim());
        agendamento.setValor(request.valor());
        if (perfil == Perfil.ADMIN && Boolean.TRUE.equals(request.aplicarValorATodosDoCliente())) {
            repricarAgendamentosDoCliente(agendamento.getCliente().getId(), request.valor());
        }
        mapperService.updateEndereco(agendamento.getEndereco(), request.endereco());
        agendamento.setDataHora(request.dataHora());
        agendamento.setObservacoes(request.observacoes());
        if (perfil == Perfil.ADMIN) {
            agendamento.setDiarista(resolverDiarista(request.diaristaId()));
        }
        return agendamento;
    }

    @Transactional
    public Agendamento atribuirDiarista(Long id, Long diaristaId, Authentication authentication) {
        Agendamento agendamento = buscar(id, authentication);
        agendamento.setDiarista(resolverDiarista(diaristaId));
        if (agendamento.getDiarista() != null && agendamento.getStatus() == StatusAgendamento.SOLICITADO) {
            agendamento.setStatus(StatusAgendamento.CONFIRMADO);
        }
        return agendamento;
    }

    /**
     * Notes are shared context for the job, so every role that can see the booking may write them.
     */
    @Transactional
    public Agendamento atualizarObservacoes(Long id, String observacoes, Authentication authentication) {
        Agendamento agendamento = buscar(id, authentication);
        agendamento.setObservacoes(observacoes == null || observacoes.isBlank() ? null : observacoes.trim());
        return agendamento;
    }

    @Transactional
    public Agendamento atualizarStatus(Long id, StatusAgendamento status, Authentication authentication) {
        Agendamento agendamento = buscar(id, authentication);
        agendamento.setStatus(status);
        return agendamento;
    }

    @Transactional
    public void remover(Long id, Authentication authentication) {
        agendamentoRepository.delete(buscar(id, authentication));
    }

    @Transactional
    public void removerSerie(Long id, Authentication authentication) {
        Agendamento agendamento = buscar(id, authentication);
        if (agendamento.getGrupoAgendamentoId() == null) {
            agendamentoRepository.delete(agendamento);
            return;
        }
        agendamentoRepository.deleteAll(
                agendamentoRepository.findByGrupoAgendamentoIdAndClienteId(
                        agendamento.getGrupoAgendamentoId(),
                        agendamento.getCliente().getId()
                )
        );
    }

    /**
     * Same access as reading the booking: whoever can see it may know how big its series is. The
     * schedule desk can move a booking to another customer while editing it, and a repricing then
     * applies to that customer, so it may ask for the count of {@code outroClienteId} instead.
     */
    public AgendamentoContagens contagens(Long id, Long outroClienteId, Authentication authentication) {
        Agendamento agendamento = buscar(id, authentication);
        Long clienteId = agendamento.getCliente().getId();
        long serie = agendamento.getGrupoAgendamentoId() == null
                ? 1
                : agendamentoRepository.countByGrupoAgendamentoIdAndClienteId(agendamento.getGrupoAgendamentoId(), clienteId);
        Perfil perfil = perfil(authentication);
        Long clienteContado = outroClienteId != null && (perfil == Perfil.ADMIN || perfil == Perfil.ASSISTENTE_VIRTUAL)
                ? outroClienteId
                : clienteId;
        return new AgendamentoContagens(serie, agendamentoRepository.countByClienteId(clienteContado));
    }

    /** A booking starts from what is already known about the customer, and is editable from then on. */
    private String observacoesIniciais(String observacoes, Cliente cliente) {
        if (observacoes != null && !observacoes.isBlank()) {
            return observacoes.trim();
        }
        String doCliente = cliente.getObservacoes();
        return doCliente == null || doCliente.isBlank() ? null : doCliente.trim();
    }

    /**
     * A past date exists only so finished work can be recorded for reporting, so it is limited to a
     * single booking made by whoever runs the schedule. Everything else must be scheduled ahead.
     */
    private void validarDataHora(AgendamentoRequest request, Perfil perfil) {
        if (!request.dataHora().isBefore(LocalDateTime.now())) {
            return;
        }
        if (perfil == Perfil.CLIENTE) {
            throw new BusinessException("Bookings cannot be scheduled in the past");
        }
        if (request.recorrencia() != null && request.recorrencia().recorrente()) {
            throw new BusinessException(
                    "A recurring booking cannot start in the past. Past dates are only allowed for a single booking.");
        }
    }

    /** Repricing on request: the new price becomes this customer's price on every booking. */
    private void repricarAgendamentosDoCliente(Long clienteId, java.math.BigDecimal valor) {
        agendamentoRepository.findByClienteId(clienteId)
                .forEach(agendamento -> agendamento.setValor(valor));
    }

    private Cliente resolverCliente(AgendamentoRequest request, Authentication authentication) {
        if (perfil(authentication) == Perfil.CLIENTE) {
            return clienteRepository.findByUsuarioEmail(email(authentication))
                    .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        }
        if (request.clienteId() == null) {
            throw new BusinessException("customerId is required when booking on behalf of a customer");
        }
        return clienteRepository.findById(request.clienteId())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
    }

    private Diarista resolverDiarista(Long diaristaId) {
        if (diaristaId == null) {
            return null;
        }
        return diaristaRepository.findById(diaristaId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
    }

    private String resolverGrupoAgendamento(String grupoAgendamentoId) {
        if (grupoAgendamentoId == null || grupoAgendamentoId.isBlank()) {
            return UUID.randomUUID().toString();
        }
        try {
            return UUID.fromString(grupoAgendamentoId).toString();
        } catch (IllegalArgumentException exception) {
            throw new BusinessException("Invalid booking group identifier");
        }
    }

    private void validarAcesso(Agendamento agendamento, Authentication authentication) {
        Perfil perfil = perfil(authentication);
        String email = email(authentication);
        if (perfil == Perfil.ADMIN || perfil == Perfil.ASSISTENTE_VIRTUAL) {
            return;
        }
        if (perfil == Perfil.CLIENTE
                && agendamento.getCliente().getUsuario().getEmail().equals(email)) {
            return;
        }
        if (perfil == Perfil.DIARISTA
                && agendamento.getDiarista() != null
                && agendamento.getDiarista().getUsuario() != null
                && agendamento.getDiarista().getUsuario().getEmail().equals(email)
                && dentroDaJanelaDiarista(agendamento.getDataHora())) {
            return;
        }
        throw new AccessDeniedException("Access to this booking was denied");
    }

    private boolean dentroDaJanelaDiarista(LocalDateTime dataHora) {
        return !dataHora.isBefore(inicioJanelaDiarista()) && dataHora.isBefore(fimJanelaDiarista());
    }

    private LocalDateTime inicioJanelaDiarista() {
        return LocalDate.now().atStartOfDay();
    }

    private LocalDateTime fimJanelaDiarista() {
        return LocalDate.now().plusDays(JANELA_DIAS_DIARISTA).atStartOfDay();
    }

    private Perfil perfil(Authentication authentication) {
        return ((UsuarioDetails) authentication.getPrincipal()).getUsuario().getPerfil();
    }

    private String email(Authentication authentication) {
        return authentication.getName();
    }
}
