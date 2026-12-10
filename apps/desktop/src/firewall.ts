import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export function buildWindowsFirewallRuleArgs(port: number): string[] {
  return [
    'advfirewall',
    'firewall',
    'add',
    'rule',
    `name=ZiNC Buffet ERP (Porta ${port})`,
    'dir=in',
    'action=allow',
    'protocol=TCP',
    `localport=${port}`,
  ];
}

export function getLinuxUfwCommand(port: number): string {
  return `sudo ufw allow ${port}/tcp`;
}

export async function allowWindowsFirewallPort(port: number): Promise<{
  success: boolean;
  message: string;
}> {
  if (process.platform !== 'win32') {
    return {
      success: false,
      message: `No Linux, execute no terminal: ${getLinuxUfwCommand(port)}`,
    };
  }

  try {
    await execFileAsync('netsh', buildWindowsFirewallRuleArgs(port));
    return {
      success: true,
      message: `Porta ${port} liberada no Firewall do Windows.`,
    };
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error
          ? `Não foi possível liberar automaticamente (execute como administrador se necessário): ${err.message}`
          : 'Não foi possível liberar a porta no Firewall do Windows.',
    };
  }
}
