# Administração NexusNote

A conta confirmada `laboratoriocosmicoedu@gmail.com` abre diretamente no dashboard. Outras contas não podem consultar ou alterar dados administrativos por essa função, mesmo que modifiquem a interface ou seus metadados.

## Recursos

- Consulta das quantidades de estudantes, turmas, cadernos e envios.
- Distribuição de estudantes por turma e cadastros recentes.
- Cadastro individual de estudantes com nome, código único, turma e senha inicial.
- Cadastro de turmas na tabela `classes` existente.
- Redefinição de senha de estudantes, mediante confirmação no painel. A senha anterior não é exibida ou exigida. O servidor usa sempre o padrão solicitado pela administração, ignorando senhas enviadas pelo navegador. Entregue-o individualmente; uma senha comum aumenta o risco de acesso indevido.

O código é normalizado para minúsculas e usado como `${codigo}@nexusnote.local` exclusivamente para autenticação. A criação administrativa confirma essa conta específica, pois ela não tem caixa de e-mail. O autocadastro foi removido do site; desative também novos cadastros públicos nas configurações de autenticação do serviço. Professores precisam de contas provisionadas previamente. Senhas têm no mínimo oito caracteres e não são salvas em perfis, logs ou arquivos. Não há recuperação por e-mail para acessos por código.

## Implantação

O workflow existente passa a publicar também `nexusnote-admin`. A função verifica o token na própria execução, por isso o deploy usa `--no-verify-jwt`, sem tornar os dados públicos. Usa as variáveis padrão do serviço: `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`; nenhuma credencial administrativa vai para o navegador.

É necessário que a conta administrativa já exista e esteja confirmada. As funções existentes `nexusnote_list_students` e `nexusnote_assign_student_class` precisam permitir a gestão por essa conta. O código dessas funções e as políticas do banco não estão neste repositório: se não autorizarem a conta, o painel mostra o erro e não finge sucesso. Não foi feita mudança de esquema ou de políticas.

O cadastro é desfeito quando não é possível salvar perfil ou vínculo de turma; uma falha na compensação é sinalizada explicitamente. O perfil usa os campos existentes `id`, `full_name`, `role`. A turma usa o vínculo já gerido pelas funções existentes. Códigos únicos são garantidos pela unicidade do endereço de autenticação derivado.

## Verificação

`node --test tests/*.test.cjs` verifica os códigos, a autorização da conta e a navegação de visitantes e estudantes. Testes do manipulador com serviços simulados também são mantidos no projeto Lovable, em `src/test/nexus-admin.test.ts`. As telas foram exercitadas em Chromium com dados fictícios. Nenhuma senha de estudante real foi redefinida para testar.

Importação em lote não faz parte desta entrega; o cadastro solicitado no painel é individual.

## Turmas docentes

Todos os professores recebem as turmas cujo criador é a conta administrativa confirmada atual. Turmas anteriormente criadas por professores não aparecem na seleção de publicação; nenhum registro existente é apagado. O professor não cria, edita nem exclui turmas no site. Atualizar turmas consulta novamente a administração.

A ação `save-notebook` valida a sessão, o perfil docente, a turma administrativa atual e a propriedade do caderno. O nome da turma vem do servidor, e o salvamento usa as permissões do próprio professor. A função não concede permissão de escrita que o banco negue.

Para impedir também gravações diretas fora do site, o proprietário deve instalar uma validação equivalente nas políticas ou gatilhos existentes de `digital_notebooks` e restringir gravações de `classes` ao administrador. As políticas atuais não estão acessíveis por esta conexão GitHub; a validação da função não substitui essa proteção.
