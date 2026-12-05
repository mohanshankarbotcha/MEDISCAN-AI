/**
 * Database Service for Midiscanai using Prisma ORM
 * Includes graceful fallback when DATABASE_URL is not provisioned (e.g. serverless hobby tier).
 */

import pkg from '@prisma/client';
const { PrismaClient } = pkg;

let prismaInstance = null;
let dbUnavailableWarned = false;

function getPrismaClient() {
  if (!process.env.DATABASE_URL) {
    if (!dbUnavailableWarned) {
      console.warn('[DatabaseService] DATABASE_URL is not configured — running in stateless serverless mode (DB persistence skipped).');
      dbUnavailableWarned = true;
    }
    return null;
  }

  if (!prismaInstance) {
    try {
      prismaInstance = global.prisma || new PrismaClient({
        log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['warn', 'error'],
      });
      if (process.env.NODE_ENV === 'development') global.prisma = prismaInstance;
    } catch (err) {
      if (!dbUnavailableWarned) {
        console.warn('[DatabaseService] PrismaClient initialization failed — continuing without DB persistence:', err.message);
        dbUnavailableWarned = true;
      }
      return null;
    }
  }
  return prismaInstance;
}

const prismaProxy = new Proxy({}, {
  get(_target, prop) {
    const client = getPrismaClient();
    if (!client) return undefined;
    return client[prop];
  }
});

export default prismaProxy;

export class ReportService {
  static async createReport(data) {
    const client = getPrismaClient();
    if (!client) {
      return { id: null, ...data };
    }
    try {
      return await client.report.create({ data });
    } catch (err) {
      console.warn('[DatabaseService] createReport failed (continuing without DB persistence):', err.message);
      return { id: null, ...data };
    }
  }

  static async findReportByFileId(fileId) {
    const client = getPrismaClient();
    if (!client) return null;
    try {
      return await client.report.findUnique({
        where: { fileId },
        include: { analysisResult: true }
      });
    } catch (err) {
      console.warn('[DatabaseService] findReportByFileId failed:', err.message);
      return null;
    }
  }

  static async markReportDeleted(fileId) {
    const client = getPrismaClient();
    if (!client) return null;
    try {
      return await client.report.update({
        where: { fileId },
        data: { isDeleted: true }
      });
    } catch (err) {
      console.warn('[DatabaseService] markReportDeleted failed:', err.message);
      return null;
    }
  }
}

export class AnalysisService {
  static async saveAnalysisResult(data) {
    const client = getPrismaClient();
    if (!client || !data?.reportId) {
      return null;
    }
    try {
      const formattedData = {
        ...data,
        extracted_metrics: typeof data.extracted_metrics === 'object' ? JSON.stringify(data.extracted_metrics) : data.extracted_metrics
      };
      return await client.analysisResult.create({ data: formattedData });
    } catch (err) {
      console.warn('[DatabaseService] saveAnalysisResult failed (continuing without DB persistence):', err.message);
      return null;
    }
  }

  static async findResultByFileId(fileId) {
    const client = getPrismaClient();
    if (!client) return null;
    try {
      const result = await client.analysisResult.findUnique({
        where: { fileId }
      });
      if (result && typeof result.extracted_metrics === 'string') {
        try { result.extracted_metrics = JSON.parse(result.extracted_metrics); } catch {}
      }
      return result;
    } catch (err) {
      console.warn('[DatabaseService] findResultByFileId failed:', err.message);
      return null;
    }
  }

  static async getResultsByUserId(userId, limit = 10) {
    const client = getPrismaClient();
    if (!client) return [];
    try {
      const results = await client.analysisResult.findMany({
        where: {
          report: { userId }
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { report: true }
      });
      return results.map(result => {
        if (typeof result.extracted_metrics === 'string') {
          try { result.extracted_metrics = JSON.parse(result.extracted_metrics); } catch {}
        }
        return result;
      });
    } catch (err) {
      console.warn('[DatabaseService] getResultsByUserId failed:', err.message);
      return [];
    }
  }
}

export class AuditService {
  static async log(action, options = {}) {
    const client = getPrismaClient();
    if (!client) return;
    try {
      const { userId, resourceType, resourceId, ipAddress, additionalData } = options;
      await client.auditLog.create({
        data: {
          action,
          userId,
          resourceType,
          resourceId,
          ipAddress,
          additionalData: additionalData ? JSON.stringify(additionalData) : null
        }
      });
    } catch (err) {
      console.warn('[DatabaseService] Audit logging skipped:', err.message);
    }
  }
}
