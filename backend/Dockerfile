FROM mcr.microsoft.com/dotnet/sdk:10.0.401 AS build
WORKDIR /src

COPY backend/ ./backend/
RUN dotnet restore backend/Solqaryn.sln
RUN dotnet publish backend/src/API/Solqaryn.API.csproj \
    --configuration Release \
    --no-restore \
    --output /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://0.0.0.0:10000
ENV DOTNET_EnableDiagnostics=0

USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssh-client \
    && rm -rf /var/lib/apt/lists/*

RUN install -d -m 0700 -o "$APP_UID" /run/qa-media
COPY --from=build /app/publish .

COPY --chmod=0755 backend/ops/qa-hostinger-start.sh /app/qa-hostinger-start.sh
USER $APP_UID

EXPOSE 10000
ENTRYPOINT ["/app/qa-hostinger-start.sh"]
