package com.faxina.agendamentos.repository;

import com.faxina.agendamentos.domain.UsuarioLog;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface UsuarioLogRepository extends JpaRepository<UsuarioLog, Long> {
    List<UsuarioLog> findByUsuarioIdOrderByDataHoraDesc(Long usuarioId);

    @Modifying
    @Query("delete from UsuarioLog l where l.dataHora < :limite")
    int deleteByDataHoraBefore(LocalDateTime limite);
}
