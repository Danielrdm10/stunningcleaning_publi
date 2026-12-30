package com.faxina.agendamentos.controller;

import com.faxina.agendamentos.domain.Agendamento;
import com.faxina.agendamentos.dto.AgendamentoContagens;
import com.faxina.agendamentos.dto.AgendamentoRequest;
import com.faxina.agendamentos.dto.AtribuirDiaristaRequest;
import com.faxina.agendamentos.dto.AtualizarStatusRequest;
import com.faxina.agendamentos.dto.ObservacoesRequest;
import com.faxina.agendamentos.service.AgendamentoService;
import jakarta.validation.Valid;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/agendamentos")
public class AgendamentoController {

    private final AgendamentoService agendamentoService;

    public AgendamentoController(AgendamentoService agendamentoService) {
        this.agendamentoService = agendamentoService;
    }

    @GetMapping
    public List<Agendamento> listar(
            Authentication authentication,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime inicio,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime fim
    ) {
        return agendamentoService.listar(authentication, inicio, fim);
    }

    @GetMapping("/{id}")
    public Agendamento buscar(@PathVariable Long id, Authentication authentication) {
        return agendamentoService.buscarParaLeitura(id, authentication);
    }

    @GetMapping("/{id}/contagens")
    public AgendamentoContagens contagens(
            @PathVariable Long id,
            @RequestParam(required = false) Long clienteId,
            Authentication authentication
    ) {
        return agendamentoService.contagens(id, clienteId, authentication);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','CLIENTE','ASSISTENTE_VIRTUAL')")
    public Agendamento criar(@Valid @RequestBody AgendamentoRequest request, Authentication authentication) {
        return agendamentoService.criar(request, authentication);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','CLIENTE')")
    public Agendamento atualizar(
            @PathVariable Long id,
            @Valid @RequestBody AgendamentoRequest request,
            Authentication authentication
    ) {
        return agendamentoService.atualizar(id, request, authentication);
    }

    @PatchMapping("/{id}/diarista")
    @PreAuthorize("hasAnyRole('ADMIN','ASSISTENTE_VIRTUAL')")
    public Agendamento atribuirDiarista(
            @PathVariable Long id,
            @RequestBody AtribuirDiaristaRequest request,
            Authentication authentication
    ) {
        return agendamentoService.atribuirDiarista(id, request.diaristaId(), authentication);
    }

    @PatchMapping("/{id}/observacoes")
    public Agendamento atualizarObservacoes(
            @PathVariable Long id,
            @Valid @RequestBody ObservacoesRequest request,
            Authentication authentication
    ) {
        return agendamentoService.atualizarObservacoes(id, request.observacoes(), authentication);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN','ASSISTENTE_VIRTUAL')")
    public Agendamento atualizarStatus(
            @PathVariable Long id,
            @Valid @RequestBody AtualizarStatusRequest request,
            Authentication authentication
    ) {
        return agendamentoService.atualizarStatus(id, request.status(), authentication);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN','CLIENTE','ASSISTENTE_VIRTUAL')")
    public void remover(@PathVariable Long id, Authentication authentication) {
        agendamentoService.remover(id, authentication);
    }

    @DeleteMapping("/{id}/series")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN','CLIENTE','ASSISTENTE_VIRTUAL')")
    public void removerSerie(@PathVariable Long id, Authentication authentication) {
        agendamentoService.removerSerie(id, authentication);
    }
}
