package com.faxina.agendamentos.controller;

import com.faxina.agendamentos.domain.Diarista;
import com.faxina.agendamentos.dto.CadastroDiaristaRequest;
import com.faxina.agendamentos.service.DiaristaService;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/diaristas")
public class DiaristaController {

    private final DiaristaService diaristaService;

    public DiaristaController(DiaristaService diaristaService) {
        this.diaristaService = diaristaService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','CLIENTE','ASSISTENTE_VIRTUAL')")
    public List<Diarista> listar() {
        return diaristaService.listar();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','CLIENTE','ASSISTENTE_VIRTUAL')")
    public Diarista buscar(@PathVariable Long id) {
        return diaristaService.buscar(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    public Diarista criar(@Valid @RequestBody CadastroDiaristaRequest request) {
        return diaristaService.criar(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public Diarista atualizar(@PathVariable Long id, @Valid @RequestBody CadastroDiaristaRequest request) {
        return diaristaService.atualizar(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMIN')")
    public void remover(@PathVariable Long id) {
        diaristaService.remover(id);
    }
}
