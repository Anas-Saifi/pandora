FROM node:22-slim

RUN apt-get update && apt-get install -y curl && apt-get clean && rm -rf /var/lib/apt/lists/*

COPY compile_page.sh /compile_page.sh
RUN chmod +x /compile_page.sh

WORKDIR /home/user/nextjs-app

RUN npx --yes create-next-app@15.3.3 . --yes

RUN npx --yes shadcn@latest init --yes --force --base radix --preset rhea < /dev/null
RUN npx --yes shadcn@latest add --all --yes < /dev/null

# fail the build loudly if shadcn didn't actually install
RUN test -f components.json && test -f components/ui/button.tsx

RUN mv /home/user/nextjs-app/* /home/user/ && rm -rf /home/user/nextjs-app

WORKDIR /home/user