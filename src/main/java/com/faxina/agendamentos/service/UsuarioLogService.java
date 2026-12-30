package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Usuario;
import com.faxina.agendamentos.domain.UsuarioLog;
import com.faxina.agendamentos.repository.UsuarioLogRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UsuarioLogService {

    private static final long DIAS_RETENCAO = 30;

    private final UsuarioLogRepository usuarioLogRepository;

    public UsuarioLogService(UsuarioLogRepository usuarioLogRepository) {
        this.usuarioLogRepository = usuarioLogRepository;
    }

    public List<UsuarioLog> listarPorUsuario(Long usuarioId) {
        return usuarioLogRepository.findByUsuarioIdOrderByDataHoraDesc(usuarioId);
    }

    @Transactional
    public void limparTodos() {
        usuarioLogRepository.deleteAllInBatch();
    }

    @Transactional
    public void registrar(Usuario usuario, String acao) {
        UsuarioLog log = new UsuarioLog();
        log.setUsuarioId(usuario.getId());
        log.setLogin(usuario.getEmail());
        log.setDataHora(LocalDateTime.now());
        log.setAcao(acao);
        usuarioLogRepository.save(log);
        removerExpirados();
    }

    /** Logs are a rolling window: anything older than the retention period is dropped. */
    @Transactional
    @Scheduled(cron = "0 0 3 * * *")
    public void removerExpirados() {
        usuarioLogRepository.deleteByDataHoraBefore(LocalDateTime.now().minusDays(DIAS_RETENCAO));
    }
}
