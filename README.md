# Agenda Jovens Adesa 829

Este site mostra a agenda do grupo de jovens em um calendário. Quem participa abre a página do grupo. Quem organiza entra numa página separada para incluir, mudar ou tirar eventos.

## Links

- Página do grupo (pode mandar no WhatsApp): https://gabriel7z.github.io/Agenda-jovems/
- Página para organizar (não mande este link no grupo): https://gabriel7z.github.io/Agenda-jovems/admin/

Os eventos que já estão no site começam com **Exemplo:**. São só um modelo. Troque pelos eventos de verdade na página de organizar.

## Ligar o site (uma vez)

1. Abra este repositório no GitHub.
2. Clique em **Settings** (Configurações).
3. No menu da esquerda, clique em **Pages**.
4. Em **Build and deployment**, no campo **Source**, escolha **GitHub Actions**.

Quando as mudanças forem aceitas na branch principal, o site entra no ar sozinho. Cada vez que alguém salvar a agenda, a página do grupo atualiza em cerca de 1 a 2 minutos.

## Criar a chave para salvar

A página de organizar pede uma chave do GitHub. Ela serve só para gravar os eventos. Faça assim:

1. Abra https://github.com/settings/personal-access-tokens/new
2. Dê um nome fácil de lembrar, por exemplo **Agenda Jovens**, e escolha até quando a chave vale.
3. Em **Repository access**, escolha **Only select repositories** e marque só **Agenda-jovems**.
4. Em **Repository permissions**, abra **Contents** e marque **Read and write** (ler e escrever).
5. Não marque outras permissões.
6. Clique em **Generate token** e copie a chave. O GitHub só mostra ela uma vez.
7. Abra a página de organizar, cole a chave e toque em **Guardar chave neste navegador**.

A chave fica só naquele celular ou computador. Para apagar, toque em **Sair / esquecer chave**.

## No dia a dia

1. Abra a página de organizar.
2. Adicione, edite, duplique ou exclua os eventos. Título e data são obrigatórios.
3. Toque em **Salvar no site**.
4. Espere 1 a 2 minutos e confira a página do grupo.

Se ao salvar aparecer um aviso de permissão, a branch principal pode estar pedindo um pull request para qualquer mudança. Nesse caso, a chave não consegue gravar direto. Em **Settings**, nas regras da branch principal, deixe a sua conta gravar sem esse pedido.
