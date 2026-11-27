using System.Reflection;
using AUTO360.Application.Modules.System;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace AUTO360.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(Assembly.GetExecutingAssembly());
        services.AddScoped<ISystemStatusService, SystemStatusService>();
        return services;
    }
}
