package com.faxina.agendamentos.repository;

import com.faxina.agendamentos.domain.Cliente;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClienteRepository extends JpaRepository<Cliente, Long> {

    /** Login and address are EAGER, so the list is joined in one query instead of two per row. */
    @Override
    @EntityGraph(attributePaths = {"usuario", "endereco"})
    List<Cliente> findAll();

    Optional<Cliente> findByUsuarioEmail(String email);
}
