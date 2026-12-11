// Harbour Freight Co.: a made up firm with 61 components of real public products (plan section 13).
// The numbers hold on the film day: "61 components. 14 are past end of support. 9 more end within 90 days."
import type { Component, Matters } from '../types';

export const SAMPLE_FIRM = 'Harbour Freight Co.';
/** The fixed "as of" day of the film and of JUDGES.md. */
export const SAMPLE_AS_OF = '2026-12-15';
export const SAMPLE_LINE = '61 components. 14 are past end of support. 9 more end within 90 days.';

type Row = [name: string, product: string, version: string, matters: Matters, where?: string];

const PAST: Row[] = [
  ['Node.js 20 on the billing service', 'nodejs', '20.11.1', 'high', 'production'],
  ['Python 3.9 for the reporting jobs', 'python', '3.9.18', 'normal', 'production'],
  ['PostgreSQL 13 behind billing', 'postgresql', '13.4', 'high', 'production'],
  ['Ubuntu 20.04 on the build agents', 'ubuntu', '20.04.6', 'normal', 'build'],
  ['Windows 10 22H2 on the office PCs', 'windows', '10-22h2', 'normal', 'office'],
  ['MySQL 8.0 for the support portal', 'mysql', '8.0.35', 'normal', 'production'],
  ['Kubernetes 1.32 in the staging cluster', 'kubernetes', '1.32', 'low', 'staging'],
  ['PHP 8.1 on the old storefront', 'php', '8.1.2', 'normal', 'production'],
  ['Ruby 3.2 in the invoice mailer', 'ruby', '3.2.2', 'low', 'production'],
  ['Android 13 on the warehouse scanners', 'android', '13', 'high', 'warehouse'],
  ['Django 4.2 in the partner portal', 'django', '4.2', 'normal', 'production'],
  ['Elasticsearch 7 for the search box', 'elasticsearch', '7.17', 'normal', 'production'],
  ['Debian 11 on the mail relay', 'debian', '11', 'normal', 'production'],
  ['Angular 19 in the ops dashboard', 'angular', '19', 'low', 'office'],
];
const SOON: Row[] = [
  ['Windows Server 2016 on the file servers', 'windows-server', '2016', 'high', 'datacentre'],
  ['Spring Boot 4.0 in the payments API', 'spring-boot', '4.0', 'high', 'production'],
  ['PHP 8.2 on the marketing site', 'php', '8.2', 'low', 'production'],
  ['Laravel 12 in the booking app', 'laravel', '12', 'normal', 'production'],
  ['RabbitMQ 4.3 for order events', 'rabbitmq', '4.3', 'high', 'production'],
  ['Redis 8.8 for sessions', 'redis', '8.8', 'normal', 'production'],
  ['Grafana 13.0 for the status wall', 'grafana', '13.0', 'low', 'office'],
  ['Kubernetes 1.35 in production', 'kubernetes', '1.35', 'high', 'production'],
  ['Symfony 8.1 in the customs portal', 'symfony', '8.1', 'normal', 'production'],
];
const LATER: Row[] = [
  ['Node.js 22 on the customer API', 'nodejs', '22.11.0', 'normal', 'production'],
  ['Node.js 24 on the new checkout', 'nodejs', '24.1.0', 'high', 'production'],
  ['Node.js 22 on the notification worker', 'nodejs', '22.4.1', 'normal', 'production'],
  ['Python 3.12 for the data pipeline', 'python', '3.12.3', 'normal', 'production'],
  ['Python 3.13 in the scoring service', 'python', '3.13.0', 'normal', 'production'],
  ['Python 3.11 for the finance scripts', 'python', '3.11.9', 'low', 'office'],
  ['PostgreSQL 16 for the customer database', 'postgresql', '16.2', 'high', 'production'],
  ['PostgreSQL 17 for analytics', 'postgresql', '17.0', 'normal', 'production'],
  ['PostgreSQL 15 for the HR system', 'postgresql', '15.6', 'normal', 'production'],
  ['MySQL 8.4 for the intranet', 'mysql', '8.4.0', 'low', 'office'],
  ['MySQL 9.7 for the staging lab', 'mysql', '9.7', 'low', 'lab'],
  ['Ubuntu 22.04 on the app servers', 'ubuntu', '22.04.3', 'normal', 'production'],
  ['Ubuntu 24.04 on the new app servers', 'ubuntu', '24.04', 'normal', 'production'],
  ['Windows Server 2019 on the print servers', 'windows-server', '2019', 'low', 'office'],
  ['Windows Server 2022 for the domain controllers', 'windows-server', '2022', 'high', 'datacentre'],
  ['Windows Server 2025 for the new domain', 'windows-server', '2025', 'normal', 'datacentre'],
  ['Angular 21 in the customer portal', 'angular', '21', 'normal', 'production'],
  ['Angular 22 in the new admin', 'angular', '22', 'low', 'production'],
  ['Django 5.2 in the HR portal', 'django', '5.2', 'normal', 'production'],
  ['Django 6.0 in the pricing tool', 'django', '6.0', 'normal', 'production'],
  ['Redis 7.2 for the cache', 'redis', '7.2', 'normal', 'production'],
  ['MongoDB 7.0 for the catalogue', 'mongodb', '7.0', 'normal', 'production'],
  ['MongoDB 8.0 for the events log', 'mongodb', '8.0', 'normal', 'production'],
  ['PHP 8.3 on the shop', 'php', '8.3', 'normal', 'production'],
  ['PHP 8.4 on the new shop', 'php', '8.4', 'normal', 'production'],
  ['Ruby 3.3 in the quote tool', 'ruby', '3.3', 'low', 'production'],
  ['Ruby 3.4 in the labels tool', 'ruby', '3.4', 'low', 'production'],
  ['.NET 10 in the driver app backend', 'dotnet', '10', 'normal', 'production'],
  ['Debian 12 on the DNS servers', 'debian', '12', 'high', 'production'],
  ['Debian 13 on the lab servers', 'debian', '13', 'low', 'lab'],
  ['Red Hat Enterprise Linux 9 on the database hosts', 'rhel', '9', 'high', 'datacentre'],
  ['Red Hat Enterprise Linux 8 on the batch hosts', 'rhel', '8', 'normal', 'datacentre'],
  ['Amazon Linux 2023 in the cloud account', 'amazon-linux', '2023', 'normal', 'cloud'],
  ['Laravel 13 in the new booking app', 'laravel', '13', 'normal', 'production'],
  ['Rails 8.1 in the support tool', 'rails', '8.1', 'low', 'production'],
];
/** No public date for these releases: the board says "No date published". It never says fine. */
const NODATE: Row[] = [
  ['React 19 in the customer portal', 'react', '19', 'normal', 'production'],
  ['Android 15 on the new driver phones', 'android', '15', 'normal', 'field'],
  ['Go 1.26 in the route planner', 'go', '1.26', 'normal', 'production'],
];

const OWNERS = ['Platform team', 'Billing team', 'Data team', 'IT operations', 'Web team', 'Warehouse systems'];

export function sampleComponents(): Component[] {
  return [...PAST, ...SOON, ...LATER, ...NODATE].map(([name, product, version, matters, where], i) => ({
    id: `c${String(i + 1).padStart(2, '0')}`,
    name, product, version, matters, where,
    owner: OWNERS[i % OWNERS.length],
  }));
}
