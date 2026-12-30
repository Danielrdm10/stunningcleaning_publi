package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Cliente;
import com.faxina.agendamentos.domain.Diarista;
import com.faxina.agendamentos.domain.Perfil;
import com.faxina.agendamentos.domain.Usuario;
import com.faxina.agendamentos.dto.AuthResponse;
import com.faxina.agendamentos.dto.CadastroClienteRequest;
import com.faxina.agendamentos.dto.CadastroDiaristaRequest;
import com.faxina.agendamentos.dto.LoginRequest;
import com.faxina.agendamentos.exception.BusinessException;
import com.faxina.agendamentos.repository.ClienteRepository;
import com.faxina.agendamentos.repository.DiaristaRepository;
import com.faxina.agendamentos.repository.UsuarioRepository;
import com.faxina.agendamentos.security.JwtService;
import com.faxina.agendamentos.security.UsuarioDetails;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;
    private final String senhaPadraoCliente;
    private final UsuarioRepository usuarioRepository;
    private final ClienteRepository clienteRepository;
    private final DiaristaRepository diaristaRepository;
    private final MapperService mapperService;
    private final UsuarioLogService usuarioLogService;

    public AuthService(
            @Value("${app.customer.default-password}") String senhaPadraoCliente,
            JwtService jwtService,
            PasswordEncoder passwordEncoder,
            UsuarioRepository usuarioRepository,
            ClienteRepository clienteRepository,
            DiaristaRepository diaristaRepository,
            MapperService mapperService,
            UsuarioLogService usuarioLogService
    ) {
        this.jwtService = jwtService;
        this.passwordEncoder = passwordEncoder;
        this.senhaPadraoCliente = senhaPadraoCliente;
        this.usuarioRepository = usuarioRepository;
        this.clienteRepository = clienteRepository;
        this.diaristaRepository = diaristaRepository;
        this.mapperService = mapperService;
        this.usuarioLogService = usuarioLogService;
    }

    public AuthResponse login(LoginRequest request) {
        Usuario usuario = usuarioRepository.findByEmail(request.login())
                .filter(Usuario::isAtivo)
                .filter(encontrado -> passwordEncoder.matches(request.senha(), encontrado.getSenha()))
                .orElseThrow(() -> new BadCredentialsException("Credenciais invalidas"));

        usuarioLogService.registrar(usuario, "Logged in");
        return response(new UsuarioDetails(usuario));
    }

    @Transactional
    public AuthResponse cadastrarCliente(CadastroClienteRequest request) {
        String email = emailOuGerado(request.email(), "customer");
        validarEmailLivre(email);
        Usuario usuario = usuario(request.nome(), email, senhaOuPadrao(request.senha()), Perfil.CLIENTE);

        Cliente cliente = new Cliente();
        cliente.setUsuario(usuario);
        cliente.setTelefone(request.telefone());
        cliente.setEndereco(mapperService.toEndereco(request.endereco()));
        clienteRepository.save(cliente);

        return response(new UsuarioDetails(usuario));
    }

    @Transactional
    public AuthResponse cadastrarDiarista(CadastroDiaristaRequest request) {
        String login = request.login().trim();
        validarEmailLivre(login);
        String documento = request.documento() == null || request.documento().isBlank()
                ? null
                : request.documento().trim();
        if (documento != null && diaristaRepository.existsByDocumento(documento)) {
            throw new BusinessException("Documento ja cadastrado");
        }

        Usuario usuario = usuario(request.nome(), login, senhaOuPadrao(request.senha()), Perfil.DIARISTA);
        Diarista diarista = new Diarista();
        diarista.setNome(request.nome());
        diarista.setUsuario(usuario);
        diarista.setTelefone(request.telefone());
        diarista.setDocumento(documento);
        diarista.setEndereco(mapperService.toEnderecoOpcional(request.endereco()));
        diaristaRepository.save(diarista);

        return response(new UsuarioDetails(usuario));
    }

    private void validarEmailLivre(String email) {
        if (usuarioRepository.existsByEmail(email)) {
            throw new BusinessException("Email ja cadastrado");
        }
    }

    private Usuario usuario(String nome, String email, String senha, Perfil perfil) {
        Usuario usuario = new Usuario();
        usuario.setNome(nome);
        usuario.setEmail(email);
        usuario.setSenha(passwordEncoder.encode(senha));
        usuario.setPerfil(perfil);
        usuario.setAtivo(true);
        return usuario;
    }

    private String senhaOuPadrao(String senha) {
        return senha == null || senha.isBlank() ? senhaPadraoCliente : senha;
    }

    private String emailOuGerado(String email, String prefixo) {
        return email == null || email.isBlank()
                ? prefixo + "-" + System.currentTimeMillis() + "@internal.local"
                : email;
    }

    private AuthResponse response(UsuarioDetails details) {
        Usuario usuario = details.getUsuario();
        return new AuthResponse(
                jwtService.generateToken(details),
                "Bearer",
                usuario.getId(),
                usuario.getNome(),
                usuario.getEmail(),
                usuario.getPerfil()
        );
    }
}
