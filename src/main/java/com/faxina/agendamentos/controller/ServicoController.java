package com.faxina.agendamentos.controller;

import com.faxina.agendamentos.domain.Servico;
import com.faxina.agendamentos.dto.ServicoRequest;
import com.faxina.agendamentos.service.ServicoService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/servicos")
public class ServicoController {

    private final ServicoService servicoService;

    public ServicoController(ServicoService servicoService) {
        this.servicoService = servicoService;
    }

    /** Everyone who can book needs the catalogue; only the catalogue screen asks for inactive ones. */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','ASSISTENTE_VIRTUAL','CLIENTE')")
    public List<Servico> listar(@RequestParam(required = false, defaultValue = "false") boolean todos) {
        return servicoService.listar(!todos);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    public Servico criar(@Valid @RequestBody ServicoRequest request) {
        return servicoService.criar(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public Servico atualizar(@PathVariable Long id, @Valid @RequestBody ServicoRequest request) {
        return servicoService.atualizar(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMIN')")
    public void remover(@PathVariable Long id) {
        servicoService.remover(id);
    }
}
