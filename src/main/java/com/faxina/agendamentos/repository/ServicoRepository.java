package com.faxina.agendamentos.repository;

import com.faxina.agendamentos.domain.Servico;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ServicoRepository extends JpaRepository<Servico, Long> {

    List<Servico> findAllByOrderByNomeAsc();

    List<Servico> findByAtivoTrueOrderByNomeAsc();

    Optional<Servico> findByNomeIgnoreCase(String nome);
}
