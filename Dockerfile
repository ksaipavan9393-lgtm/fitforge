FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

COPY backend/FitForge.Domain/FitForge.Domain.csproj FitForge.Domain/
COPY backend/FitForge.Infrastructure/FitForge.Infrastructure.csproj FitForge.Infrastructure/
COPY backend/FitForge.Application/FitForge.Application.csproj FitForge.Application/
COPY backend/FitForge.API/FitForge.API.csproj FitForge.API/

RUN dotnet restore FitForge.API/FitForge.API.csproj

COPY backend/FitForge.Domain/ FitForge.Domain/
COPY backend/FitForge.Infrastructure/ FitForge.Infrastructure/
COPY backend/FitForge.Application/ FitForge.Application/
COPY backend/FitForge.API/ FitForge.API/

RUN dotnet publish FitForge.API/FitForge.API.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app

COPY --from=build /app/publish ./

ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

ENTRYPOINT ["sh", "-c", "ASPNETCORE_URLS=http://0.0.0.0:${PORT:-8080} exec dotnet FitForge.API.dll"]
