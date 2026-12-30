package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Servico;
import com.faxina.agendamentos.dto.ServicoRequest;
import com.faxina.agendamentos.exception.BusinessException;
import com.faxina.agendamentos.exception.ResourceNotFoundException;
import com.faxina.agendamentos.repository.ServicoRepository;
import java.math.RoundingMode;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ServicoService {

    private final ServicoRepository servicoRepository;

    public ServicoService(ServicoRepository servicoRepository) {
        this.servicoRepository = servicoRepository;
    }

    /** Whoever books only ever sees what is on offer; the catalogue screen sees everything. */
    public List<Servico> listar(boolean apenasAtivos) {
        return apenasAtivos
                ? servicoRepository.findByAtivoTrueOrderByNomeAsc()
                : servicoRepository.findAllByOrderByNomeAsc();
    }

    public Servico buscar(Long id) {
        return servicoRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Service not found"));
    }

    @Transactional
    public Servico criar(ServicoRequest request) {
        Servico servico = new Servico();
        aplicar(servico, request);
        return servicoRepository.save(servico);
    }

    @Transactional
    public Servico atualizar(Long id, ServicoRequest request) {
        Servico servico = buscar(id);
        aplicar(servico, request);
        return servico;
    }

    @Transactional
    public void remover(Long id) {
        // Bookings keep their own copy of the name and price, so removing a template changes none.
        servicoRepository.delete(buscar(id));
    }

    private void aplicar(Servico servico, ServicoRequest request) {
        String nome = request.nome().trim();
        servicoRepository.findByNomeIgnoreCase(nome)
                .filter(existente -> !existente.getId().equals(servico.getId()))
                .ifPresent(existente -> {
                    throw new BusinessException("There is already a service with this name");
                });
        servico.setNome(nome);
        servico.setDescricao(
                request.descricao() == null || request.descricao().isBlank() ? null : request.descricao().trim());
        servico.setValor(request.valor().setScale(2, RoundingMode.HALF_UP));
        servico.setAtivo(request.ativo() == null || request.ativo());
    }
}
