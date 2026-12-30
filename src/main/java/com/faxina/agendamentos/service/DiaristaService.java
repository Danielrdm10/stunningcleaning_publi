package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Diarista;
import com.faxina.agendamentos.domain.Perfil;
import com.faxina.agendamentos.domain.Usuario;
import com.faxina.agendamentos.dto.CadastroDiaristaRequest;
import com.faxina.agendamentos.dto.EnderecoOpcionalRequest;
import com.faxina.agendamentos.exception.BusinessException;
import com.faxina.agendamentos.exception.ResourceNotFoundException;
import com.faxina.agendamentos.repository.AgendamentoRepository;
import com.faxina.agendamentos.repository.DiaristaRepository;
import com.faxina.agendamentos.repository.UsuarioRepository;
import java.util.List;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DiaristaService {

    private final DiaristaRepository diaristaRepository;
    private final UsuarioRepository usuarioRepository;
    private final AgendamentoRepository agendamentoRepository;
    private final PasswordEncoder passwordEncoder;
    private final MapperService mapperService;
    private final TelefoneService telefoneService;

    public DiaristaService(
            DiaristaRepository diaristaRepository,
            UsuarioRepository usuarioRepository,
            AgendamentoRepository agendamentoRepository,
            PasswordEncoder passwordEncoder,
            MapperService mapperService,
            TelefoneService telefoneService
    ) {
        this.diaristaRepository = diaristaRepository;
        this.usuarioRepository = usuarioRepository;
        this.agendamentoRepository = agendamentoRepository;
        this.passwordEncoder = passwordEncoder;
        this.mapperService = mapperService;
        this.telefoneService = telefoneService;
    }

    public List<Diarista> listar() {
        return diaristaRepository.findAll();
    }

    public Diarista buscar(Long id) {
        return diaristaRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
    }

    /**
      * Only the name is required. A login is optional: employees who do not sign in are still
      * recorded, assigned to bookings and paid, they just have no system access.
      */
    @Transactional
    public Diarista criar(CadastroDiaristaRequest request) {
        String documento = documento(request.documento());
        if (documento != null && diaristaRepository.existsByDocumento(documento)) {
            throw new BusinessException("Document already registered");
        }

        Diarista diarista = new Diarista();
        diarista.setNome(request.nome().trim());
        diarista.setTelefone(telefoneService.normalizar(request.telefone()));
        diarista.setDocumento(documento);
        diarista.setEndereco(mapperService.toEnderecoOpcional(request.endereco()));

        String login = opcional(request.login());
        if (login != null) {
            diarista.setUsuario(criarLogin(login, request.senha(), request.nome().trim()));
        }
        return diaristaRepository.save(diarista);
    }

    private Usuario criarLogin(String login, String senha, String nome) {
        if (usuarioRepository.existsByEmail(login)) {
            throw new BusinessException("Login already registered");
        }
        if (senha == null || senha.isBlank()) {
            throw new BusinessException("Password is required to give this employee a login");
        }
        Usuario usuario = new Usuario();
        usuario.setNome(nome);
        usuario.setEmail(login);
        usuario.setSenha(passwordEncoder.encode(senha));
        usuario.setPerfil(Perfil.DIARISTA);
        usuario.setAtivo(true);
        return usuario;
    }

    @Transactional
    public Diarista atualizar(Long id, CadastroDiaristaRequest request) {
        Diarista diarista = buscar(id);
        String documento = documento(request.documento());
        if (documento != null
                && !documento.equals(diarista.getDocumento())
                && diaristaRepository.existsByDocumento(documento)) {
            throw new BusinessException("Document already registered");
        }

        String nome = request.nome().trim();
        diarista.setNome(nome);
        diarista.setTelefone(telefoneService.normalizar(request.telefone()));
        diarista.setDocumento(documento);
        aplicarEndereco(diarista, request.endereco());
        aplicarLogin(diarista, opcional(request.login()), request.senha(), nome);
        return diarista;
    }

    /** A login can be added to an employee who had none, or taken away without losing the employee. */
    private void aplicarLogin(Diarista diarista, String login, String senha, String nome) {
        Usuario atual = diarista.getUsuario();

        if (login == null) {
            // orphanRemoval takes the user account away; the employee record stays.
            diarista.setUsuario(null);
            return;
        }
        if (atual == null) {
            diarista.setUsuario(criarLogin(login, senha, nome));
            return;
        }
        if (!atual.getEmail().equals(login) && usuarioRepository.existsByEmail(login)) {
            throw new BusinessException("Login already registered");
        }
        atual.setNome(nome);
        atual.setEmail(login);
        if (senha != null && !senha.isBlank()) {
            atual.setSenha(passwordEncoder.encode(senha));
        }
    }

    /** Bookings outlive the employee that was assigned to them, so they are unassigned instead of deleted. */
    @Transactional
    public void remover(Long id) {
        Diarista diarista = buscar(id);
        agendamentoRepository.findByDiaristaId(id).forEach(agendamento -> agendamento.setDiarista(null));
        agendamentoRepository.flush();
        diaristaRepository.delete(diarista);
    }

    private void aplicarEndereco(Diarista diarista, EnderecoOpcionalRequest request) {
        if (request == null || request.vazio()) {
            diarista.setEndereco(null);
            return;
        }
        if (diarista.getEndereco() == null) {
            diarista.setEndereco(mapperService.toEnderecoOpcional(request));
            return;
        }
        mapperService.updateEnderecoOpcional(diarista.getEndereco(), request);
    }

    private String documento(String documento) {
        return opcional(documento);
    }

    private String opcional(String valor) {
        return valor == null || valor.isBlank() ? null : valor.trim();
    }
}
