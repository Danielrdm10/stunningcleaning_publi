package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Usuario;
import com.faxina.agendamentos.dto.UsuarioRequest;
import com.faxina.agendamentos.exception.BusinessException;
import com.faxina.agendamentos.exception.ResourceNotFoundException;
import com.faxina.agendamentos.repository.AgendamentoRepository;
import com.faxina.agendamentos.repository.ClienteRepository;
import com.faxina.agendamentos.repository.DiaristaRepository;
import com.faxina.agendamentos.repository.UsuarioRepository;
import java.util.List;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UsuarioService {

    private final UsuarioRepository usuarioRepository;
    private final ClienteRepository clienteRepository;
    private final DiaristaRepository diaristaRepository;
    private final AgendamentoRepository agendamentoRepository;
    private final PasswordEncoder passwordEncoder;

    public UsuarioService(
            UsuarioRepository usuarioRepository,
            ClienteRepository clienteRepository,
            DiaristaRepository diaristaRepository,
            AgendamentoRepository agendamentoRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.usuarioRepository = usuarioRepository;
        this.clienteRepository = clienteRepository;
        this.diaristaRepository = diaristaRepository;
        this.agendamentoRepository = agendamentoRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public List<Usuario> listar() {
        return usuarioRepository.findAll();
    }

    public Usuario buscar(Long id) {
        return usuarioRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    @Transactional
    public Usuario criar(UsuarioRequest request) {
        validarRoleSistema(request);
        String login = request.login().trim();
        if (usuarioRepository.existsByEmail(login)) {
            throw new BusinessException("Login already registered");
        }
        if (request.senha() == null || request.senha().isBlank()) {
            throw new BusinessException("Password is required");
        }

        Usuario usuario = new Usuario();
        usuario.setNome(request.nome());
        usuario.setEmail(login);
        usuario.setSenha(passwordEncoder.encode(request.senha()));
        usuario.setPerfil(request.perfil());
        usuario.setAtivo(request.ativo());
        return usuarioRepository.save(usuario);
    }

    @Transactional
    public Usuario atualizar(Long id, UsuarioRequest request) {
        validarRoleSistema(request);
        Usuario usuario = buscar(id);
        String login = request.login().trim();
        if (!usuario.getEmail().equals(login) && usuarioRepository.existsByEmail(login)) {
            throw new BusinessException("Login already registered");
        }

        usuario.setNome(request.nome());
        usuario.setEmail(login);
        usuario.setPerfil(request.perfil());
        usuario.setAtivo(request.ativo());
        if (request.senha() != null && !request.senha().isBlank()) {
            usuario.setSenha(passwordEncoder.encode(request.senha()));
        }
        return usuario;
    }

    @Transactional
    public void remover(Long id) {
        Usuario usuario = buscar(id);
        var cliente = clienteRepository.findByUsuarioEmail(usuario.getEmail());
        if (cliente.isPresent()) {
            agendamentoRepository.deleteAll(agendamentoRepository.findByClienteUsuarioEmail(usuario.getEmail()));
            clienteRepository.delete(cliente.get());
            return;
        }

        // Removing an employee's account now only withdraws system access. The employee, their
        // bookings and their pay reports stay; delete them from the Employees screen instead.
        var diarista = diaristaRepository.findByUsuarioEmail(usuario.getEmail());
        if (diarista.isPresent()) {
            diarista.get().setUsuario(null);
            diaristaRepository.saveAndFlush(diarista.get());
            return;
        }
        usuarioRepository.delete(usuario);
    }

    private void validarRoleSistema(UsuarioRequest request) {
        if (request.perfil() == com.faxina.agendamentos.domain.Perfil.CLIENTE) {
            throw new BusinessException("Customer is not a system user role");
        }
    }
}
