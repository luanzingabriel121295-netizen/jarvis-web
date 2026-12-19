# JARVIS Web

Protótipo instalável na tela inicial do iPhone, sem necessidade de Mac.

Quando o navegador não oferece acesso protegido, aparece a opção de entrar no modo de teste sem senha. Para testar login no Windows, abra pelo endereço http://localhost:8000 usando o servidor indicado abaixo. No iPhone, use HTTPS.

As cenas rápidas permitem testar iluminação para relaxar, estudar, à noite ou apagar tudo.

## Usar no iPhone

1. Hospede os arquivos desta pasta em um site HTTPS. Uma opção é GitHub Pages. Consulte https://docs.github.com/en/pages/quickstart.
2. Abra o endereço HTTPS no Safari do iPhone.
3. Toque em Compartilhar e depois Adicionar à Tela de Início. Se aparecer, ative Abrir como App da Web.
4. Crie seu usuário e senha local. Use pelo menos 8 caracteres.
5. Experimente “Jarvis, coloque a luz da sala azul”.

## Limites

- As luzes são simuladas. Não há conexão com dispositivos reais ou com o MARK.
- A conta fica no armazenamento do navegador. O verificador da senha usa PBKDF2 com salt. Este login é uma barreira local de demonstração e pode ser removido apagando os dados do site. Não use uma senha importante.
- HTTPS é necessário no iPhone para a proteção da senha e para recursos do navegador. Abrir o HTML diretamente ou por um endereço HTTP na rede local pode não funcionar.
- O microfone depende do suporte de reconhecimento de fala do navegador e de permissão. Se estiver indisponível, use texto.
- O app ainda não foi testado em um iPhone físico. A publicação não foi feita.

Para testar somente no Windows, execute `python -m http.server 8000` nesta pasta e abra http://localhost:8000.
