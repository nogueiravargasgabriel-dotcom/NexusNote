# Administração NexusNote

A conta confirmada `laboratoriocosmicoedu@gmail.com` abre diretamente no dashboard. Outras contas não podem consultar ou alterar dados administrativos por essa função, mesmo que modifiquem a interface ou seus metadados.

## Recursos

- Consulta das quantidades de estudantes, turmas, cadernos e envios.
- Distribuição de estudantes por turma e cadastros recentes.
- Cadastro individual de estudantes com nome, código único, turma e senha inicial.
- Cadastro de turmas na tabela `classes` existente.
- Redefinição de senha de estudantes, mediante confirmação no painel. A senha anterior não é exibida ou exigida.

O código é normalizado para minúsculas e usado como `${codigo}@nexusnote.local` exclusivamente para autenticação. A criação administrativa confirma essa conta específica, pois ela não tem caixa de e-mail. Não muda a confirmação das contas públicas. Senhas têm no mínimo oito caracteres e não são salvas em perfis, logs ou arquivos. Não há recuperação por e-mail para acessos por código.

## Implantação

O workflow existente passa a publicar também `nexusnote-admin`. A função verifica o token na própria execução, por isso o deploy usa `--no-verify-jwt`, sem tornar os dados públicos. Usa as variáveis padrão do serviço: `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`; nenhuma credencial administrativa vai para o navegador.

É necessário que a conta administrativa já exista e esteja confirmada. As funções existentes `nexusnote_list_students` e `nexusnote_assign_student_class` precisam permitir a gestão por essa conta. O código dessas funções e as políticas do banco não estão neste repositório: se não autorizarem a conta, o painel mostra o erro e não finge sucesso. Não foi feita mudança de esquema ou de políticas.

O cadastro é desfeito quando não é possível salvar perfil ou vínculo de turma; uma falha na compensação é sinalizada explicitamente. O perfil usa os campos existentes `id`, `full_name`, `role`. A turma usa o vínculo já gerido pelas funções existentes. Códigos únicos são garantidos pela unicidade do endereço de autenticação derivado.

## Verificação

`node --test tests/*.test.cjs` verifica os códigos, a autorização da conta e a navegação de visitantes e estudantes. Testes do manipulador com serviços simulados também são mantidos no projeto Lovable, em `src/test/nexus-admin.test.ts`. As telas foram exercitadas em Chromium com dados fictícios. Nenhuma senha de estudante real foi redefinida para testar.

Importação em lote não faz parte desta entrega; o cadastro solicitado no painel é individual.
