// Financial Manager - Main file that imports and orchestrates financial sub-modules

const ExpenseManager = require('./finances/expenseManager');
const RevenueManager = require('./finances/revenueManager');
const TransactionManager = require('./finances/transactionManager');
const ReportingManager = require('./finances/reportingManager');
const { createLogger } = require('../../utils/logger');
const eventBus = require('../../utils/eventBus');
const { withDatabaseFallback, isDatabaseAvailable } = require('../database/dbUtils');

class FinancialManager {
  constructor(game) {
    this.game = game;
    this.logger = createLogger(game);
    
    // Whether we're using database storage
    this.useDatabase = isDatabaseAvailable(game, 'transaction');
    
    // Initialize sub-modules
    this.expenseManager = new ExpenseManager(game);
    this.revenueManager = new RevenueManager(game);
    this.transactionManager = new TransactionManager(game);
    this.reportingManager = new ReportingManager(game, this.transactionManager);
    
    this.setupEventListeners();
    this.checkDatabaseAvailability();
  }

  async checkDatabaseAvailability() {
    try {
      const status = await this.game.dbAPI.getStatus();
      this.useDatabase = status && status.initialized;
      
      if (this.useDatabase) {
        this.logger.info("FinancialManager: Using database storage", "DATABASE");
      } else {
        this.logger.info("FinancialManager: Using in-memory storage", "DATABASE");
      }
    } catch (error) {
      this.logger.error(`FinancialManager: Database check failed: ${error.message}`, "DATABASE");
      this.useDatabase = false;
    }
  }

  setupEventListeners() {
    eventBus.on('healthInspectionFinished', (data) => {
      if (data.fine > 0) {
        this.game.state.player.cash -= data.fine;
        this.recordTransaction({
          type: 'expense',
          category: 'fines',
          subcategory: 'health_inspection',
          amount: data.fine,
          venueId: data.venueId
        });
      }
    });
  }
  
  // Daily financial operations
  async onNewDay() {
    // Skip if no current venue
    if (!this.game.state.currentVenue) return;
    
    // Pay daily expenses
    await this.expenseManager.payDailyExpenses();
    
    // Reset daily stats
    this.game.state.currentVenue.finances.dailyRevenue = 0;
    this.game.state.currentVenue.finances.dailyExpenses = 0;
    
    // Generate daily report
    const dailyReport = await this.reportingManager.generateDailyReport();
    
    // If using database, save the report
    if (this.useDatabase && dailyReport) {
      try {
        const reportData = {
          venue_id: this.game.state.currentVenue.id,
          type: 'daily',
          date: this.formatReportDate(dailyReport.date),
          revenue: dailyReport.revenue,
          expenses: dailyReport.expenses,
          profit: dailyReport.profit,
          profit_margin: dailyReport.profitMargin,
          customer_count: dailyReport.customerCount || 0,
          popularity: dailyReport.popularity || 0,
          customer_satisfaction: dailyReport.customerSatisfaction || 0,
          content: JSON.stringify(dailyReport)
        };
        await this.game.dbAPI.report.createReport(reportData);
      } catch (error) {
        this.logger.error(`Error saving daily report to database: ${error.message}`, 'DATABASE');
      }
    }
  }
  
  // End of week financial operations
  async onEndOfWeek() {
    // Skip if no current venue
    if (!this.game.state.currentVenue) return;
    
    // Pay staff wages
    await this.expenseManager.payStaffWages();
    
    // Reset weekly stats
    this.game.state.currentVenue.finances.weeklyRevenue = 0;
    this.game.state.currentVenue.finances.weeklyExpenses = 0;
    
    // Generate weekly report
    const weeklyReport = await this.reportingManager.generateWeeklyReport();
    
    // If using database, save the report
    if (this.useDatabase && weeklyReport) {
      try {
        const reportData = {
          venue_id: this.game.state.currentVenue.id,
          type: 'weekly',
          date: this.formatReportDate(weeklyReport.date),
          revenue: weeklyReport.revenue,
          expenses: weeklyReport.expenses,
          profit: weeklyReport.profit,
          profit_margin: weeklyReport.profitMargin,
          customer_count: weeklyReport.customerCount || 0,
          popularity: weeklyReport.popularity || 0,
          customer_satisfaction: weeklyReport.customerSatisfaction || 0,
          content: JSON.stringify(weeklyReport)
        };
        await this.game.dbAPI.report.createReport(reportData);
      } catch (error) {
        this.logger.error(`Error saving weekly report to database: ${error.message}`, 'DATABASE');
      }
    }
  }
  
  // Monthly financial operations
  async onNewMonth() {
    // Skip if no current venue
    if (!this.game.state.currentVenue) return;
    
    // Pay rent and other monthly expenses
    await this.expenseManager.payMonthlyExpenses();
    
    // Reset monthly stats
    this.game.state.currentVenue.finances.monthlyRevenue = 0;
    this.game.state.currentVenue.finances.monthlyExpenses = 0;
    
    // Generate monthly report
    const monthlyReport = await this.reportingManager.generateMonthlyReport();
    
    // If using database, save the report
    if (this.useDatabase && monthlyReport) {
      try {
        const reportData = {
          venue_id: this.game.state.currentVenue.id,
          type: 'monthly',
          date: this.formatReportDate(monthlyReport.date),
          revenue: monthlyReport.revenue,
          expenses: monthlyReport.expenses,
          profit: monthlyReport.profit,
          profit_margin: monthlyReport.profitMargin,
          customer_count: monthlyReport.customerCount || 0,
          popularity: monthlyReport.popularity || 0,
          customer_satisfaction: monthlyReport.customerSatisfaction || 0,
          content: JSON.stringify(monthlyReport)
        };
        await this.game.dbAPI.report.createReport(reportData);
      } catch (error) {
        this.logger.error(`Error saving monthly report to database: ${error.message}`, 'DATABASE');
      }
    }
  }
  
  // Yearly financial operations
  async onNewYear() {
    // Skip if no current venue
    if (!this.game.state.currentVenue) return;
    
    // Generate yearly report
    const yearlyReport = await this.reportingManager.generateYearlyReport();
    
    // If using database, save the report
    if (this.useDatabase && yearlyReport) {
      try {
        const reportData = {
          venue_id: this.game.state.currentVenue.id,
          type: 'yearly',
          date: this.formatReportDate(yearlyReport.date),
          revenue: yearlyReport.revenue,
          expenses: yearlyReport.expenses,
          profit: yearlyReport.profit,
          profit_margin: yearlyReport.profitMargin,
          customer_count: yearlyReport.customerCount || 0,
          popularity: yearlyReport.popularity || 0,
          customer_satisfaction: yearlyReport.customerSatisfaction || 0,
          content: JSON.stringify(yearlyReport)
        };
        await this.game.dbAPI.report.createReport(reportData);
      } catch (error) {
        this.logger.error(`Error saving yearly report to database: ${error.message}`, 'DATABASE');
      }
    }
  }
  
  // Helper method to format report date
  formatReportDate(dateString) {
    // Convert report date string to ISO format
    // Example: convert "2025-1" to "2025-01-01T00:00:00.000Z"
    if (!dateString) return new Date().toISOString();
    
    try {
      if (dateString.includes('-')) {
        const parts = dateString.split('-');
        if (parts.length === 2) {
          // Monthly report: "2025-1"
          const year = parseInt(parts[0]);
          const month = parseInt(parts[1]);
          return new Date(year, month - 1, 1).toISOString();
        } else if (parts.length === 3) {
          // Daily report: "2025-1-15"
          const year = parseInt(parts[0]);
          const month = parseInt(parts[1]);
          const day = parseInt(parts[2]);
          return new Date(year, month - 1, day).toISOString();
        }
      } else if (dateString.includes('W')) {
        // Weekly report: "2025-W5"
        const year = parseInt(dateString.split('-')[0]);
        const week = parseInt(dateString.split('W')[1]);
        // Approximate: first day of year + (week * 7)
        const date = new Date(year, 0, 1 + ((week - 1) * 7));
        return date.toISOString();
      } else {
        // Yearly report: "2025"
        return new Date(parseInt(dateString), 0, 1).toISOString();
      }
    } catch (error) {
      this.logger.error("Error formatting report date:", error.message);
    }
    
    // Default fallback
    return new Date().toISOString();
  }
  
  // Public methods for other modules to use
  async recordTransaction(transaction) {
    // This method needs to handle both database and in-memory state updates.
    // withDatabaseFallback is not a perfect fit here because the in-memory update
    // should happen regardless of whether the database call succeeds.

    // First, update in-memory state
    this.transactionManager.recordTransaction(transaction);

    // Then, attempt to save to database
    await withDatabaseFallback(
      this.game,
      'transaction',
      'recordTransaction',
      [transaction],
      () => {} // No fallback needed as in-memory is already done
    );
  }
  
  async getTransactions(venueId, startDate, endDate, category) {
    const options = {
      venueId,
      category,
      startDate: startDate ? this.convertGameDateToISOString(startDate) : null,
      endDate: endDate ? this.convertGameDateToISOString(endDate) : null,
    };
    return await withDatabaseFallback(
      this.game,
      'transaction',
      'getTransactions',
      [venueId, options],
      () => this.transactionManager.getTransactions(venueId, startDate, endDate, category)
    );
  }
  
  // Helper method to convert game date to ISO string
  convertGameDateToISOString(gameDate) {
    try {
      if (!gameDate) return null;
      
      const year = gameDate.year || 2025;
      const month = (gameDate.month || 1) - 1; // JS months are 0-indexed
      const day = gameDate.day || 1;
      const hour = gameDate.hour || 0;
      const minute = gameDate.minute || 0;
      
      return new Date(year, month, day, hour, minute).toISOString();
    } catch (error) {
      this.logger.error(`Error converting game date: ${error.message}`);
      return new Date().toISOString();
    }
  }
  
  async getFinancialReports(reportType) {
    const venueId = this.game.state.currentVenue?.id;
    if (!venueId) return [];

    const reports = await withDatabaseFallback(
      this.game,
      'report',
      'getReports',
      [{ venue_id: venueId, type: reportType }],
      () => this.reportingManager.getReports(reportType)
    );

    if (!Array.isArray(reports)) return [];

    return reports.map(record => {
      let content = {};
      try {
        if (typeof record.content === 'string') {
          content = JSON.parse(record.content);
        } else if (typeof record.content === 'object') {
          content = record.content;
        }
      } catch (e) {
        this.logger.error(`Error parsing report content: ${e.message}`);
      }
      return {
        ...content,
        id: record.id,
        date: record.date,
        type: record.type
      };
    });
  }
  
  async getProfitMargin(venueId, period = 'monthly') {
    const summary = await withDatabaseFallback(
      this.game,
      'transaction',
      'getFinancialSummary',
      [venueId, period],
      () => this.reportingManager.getProfitMargin(venueId, period)
    );
    return summary.profitMargin || summary;
  }
  
  async calculateItemProfitability(venueId) {
    return await withDatabaseFallback(
      this.game,
      'inventory',
      'analyzeInventoryProfitability',
      [venueId],
      () => this.revenueManager.calculateItemProfitability(venueId)
    );
  }
  
  // Enhanced methods that leverage database capabilities
  
  async getRevenueTrend(venueId, period = 'monthly', limit = 12) {
    return await withDatabaseFallback(
      this.game,
      'transaction',
      'getRevenueTrend',
      [venueId, period, limit],
      () => {
        const reports = this.reportingManager.getReports(period);
        const venueReports = reports.filter(report => report.venueId === venueId);
        return venueReports.slice(0, limit).map(report => ({
          period: report.date,
          revenue: report.revenue,
          expenses: report.expenses,
          net_income: report.profit
        }));
      }
    );
  }
  
  async getFinancialSummary(venueId, period = 'monthly') {
    return await withDatabaseFallback(
      this.game,
      'transaction',
      'getFinancialSummary',
      [venueId, period],
      () => {
        const reports = this.reportingManager.getReports(period);
        const latestReport = reports.find(report => report.venueId === venueId);
        return latestReport || {
          period,
          totalRevenue: 0,
          totalExpense: 0,
          netIncome: 0,
          profitMargin: 0,
          revenueByCategory: {},
          expensesByCategory: {}
        };
      }
    );
  }
  
  async getTopSellingItems(venueId, period = 'monthly', limit = 5) {
    return await withDatabaseFallback(
      this.game,
      'transaction',
      'getTopSellingItems',
      [venueId, { period, limit }],
      () => {
        if (this.game.customerManager && this.game.customerManager.orders) {
          return this.game.customerManager.orders.getMostPopularItems(venueId, 'all', limit);
        }
        return [];
      }
    );
  }
}

module.exports = FinancialManager;