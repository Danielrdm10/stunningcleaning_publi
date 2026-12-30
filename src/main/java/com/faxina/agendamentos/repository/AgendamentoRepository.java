package com.faxina.agendamentos.repository;

import com.faxina.agendamentos.domain.Agendamento;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AgendamentoRepository extends JpaRepository<Agendamento, Long> {

    /**
     * Every to-one on a booking is EAGER, so a plain query loads the rows and then goes back to the
     * database once per booking for each of them. Pulling the whole graph in one join keeps the list
     * endpoints at a single round trip no matter how many bookings there are. All of these are
     * to-one, so the join multiplies no rows.
     */
    @Override
    @EntityGraph(attributePaths = {
            "cliente", "cliente.usuario", "cliente.endereco",
            "diarista", "diarista.usuario", "diarista.endereco",
            "endereco"
    })
    List<Agendamento> findAll();

    @EntityGraph(attributePaths = {
            "cliente", "cliente.usuario", "cliente.endereco",
            "diarista", "diarista.usuario", "diarista.endereco",
            "endereco"
    })
    List<Agendamento> findByClienteUsuarioEmail(String email);

    @EntityGraph(attributePaths = {
            "cliente", "cliente.usuario", "cliente.endereco",
            "diarista", "diarista.usuario", "diarista.endereco",
            "endereco"
    })
    List<Agendamento> findByDiaristaUsuarioEmailAndDataHoraGreaterThanEqualAndDataHoraLessThan(
            String email,
            LocalDateTime inicio,
            LocalDateTime fim
    );

    List<Agendamento> findByClienteId(Long clienteId);

    List<Agendamento> findByDiaristaId(Long diaristaId);

    @EntityGraph(attributePaths = {
            "cliente", "cliente.usuario", "cliente.endereco",
            "diarista", "diarista.usuario", "diarista.endereco",
            "endereco"
    })
    List<Agendamento> findByDiaristaIdAndDataHoraGreaterThanEqualAndDataHoraLessThanOrderByDataHoraAsc(
            Long diaristaId,
            LocalDateTime inicio,
            LocalDateTime fim
    );

    /** Every booking in a period, whoever it belongs to: the management report reads the whole desk. */
    @EntityGraph(attributePaths = {
            "cliente", "cliente.usuario", "cliente.endereco",
            "diarista", "diarista.usuario", "diarista.endereco",
            "endereco"
    })
    List<Agendamento> findByDataHoraGreaterThanEqualAndDataHoraLessThanOrderByDataHoraAsc(
            LocalDateTime inicio,
            LocalDateTime fim
    );

    /** One customer's bookings in a period, for the customer report. */
    @EntityGraph(attributePaths = {
            "cliente", "cliente.usuario", "cliente.endereco",
            "diarista", "diarista.usuario", "diarista.endereco",
            "endereco"
    })
    List<Agendamento> findByClienteIdAndDataHoraGreaterThanEqualAndDataHoraLessThanOrderByDataHoraAsc(
            Long clienteId,
            LocalDateTime inicio,
            LocalDateTime fim
    );

    List<Agendamento> findByGrupoAgendamentoIdAndClienteId(String grupoAgendamentoId, Long clienteId);

    long countByGrupoAgendamentoIdAndClienteId(String grupoAgendamentoId, Long clienteId);

    long countByClienteId(Long clienteId);
}
