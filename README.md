# 💰 Expense Tracker - Premium Personal Finance Manager

A modern, fast, and feature-rich expense tracking application built with **Node.js, Express, and EJS**. This app helps users manage their daily finances, visualize spending habits, and set budget goals with a stunning dark-mode interface.

## 🚀 Features

### 1. 📋 Transaction Management
*   **Add/Edit/Delete**: Easily log your expenses and income.
*   **History View**: Full history with filtering by day, week, or month.
*   **Modular Payments**: Support for Cash, Bank, UPI, Credit, and Debit cards.

### 2. 📅 Scheduled Transactions
*   **Recurrence**: Create daily, weekly, or monthly recurring transactions (e.g., Rent, Salary).
*   **Automation**: The system automatically generates transactions on the scheduled date.
*   **Management**: Pause or delete schedules at any time.

### 3. 🎯 Budget Center
*   **Category Budgets**: Set monthly limits for Food, Shopping, Transport, etc.
*   **Visual Indicators**: Real-time progress bars showing percentage used.
*   **Alerts**: Get warned when you reach 70% of your budget or exceed it.

### 4. 📊 Advanced Analytics
*   **Top Spending Categories**: See exactly where your money goes with ranked lists.
*   **Transaction Frequency**: Visualize how often you spend over different time periods (Day/Week/Month).
*   **Financial Reports**: Summary of total income, expense, and net profit.

### 5. 🔔 Reminders & Alerts
*   **Bill Reminders**: Never miss a due date for bills or subscriptions.
*   **Interactive Notifications**: Toast messages and in-app alerts for critical financial events.

### 6. ✨ UI/UX Highlights
*   **Premium Dark Mode**: A sleek, dark theme by default, with light mode toggle.
*   **Flatpickr Calendar**: A high-end, positioned calendar experience for choosing dates.
*   **Responsive Design**: Optimized for both mobile and desktop views.

---

## 📁 Project Structure

This project follows a custom refactored structure for optimized organization:

*   **`task1/`**: Contains all EJS view templates (formerly `views`).
*   **`public/task2/`**: Contains all separate CSS stylesheets (formerly `public/css`).
    *   *Note: Styles were extracted from EJS files into modular CSS files to improve cacheability and maintenance.*
*   **`app.js`**: Core backend logic and Express configuration.
*   **`public/js/`**: Client-side logic for charts and interactions.

---

## 🛠️ Technology Stack

*   **Backend**: Node.js & Express
*   **Frontend**: EJS (Embedded JavaScript)
*   **Styling**: Vanilla CSS (Modular Styles)
*   **Libraries**: 
    *   `session`: For user authentication and theme persistence.
    *   `Flatpickr`: For the premium calendar UI.

---

## ⚙️ How to Run

1.  **Clone the repository**.
2.  **Install dependencies**:
    ```bash
    npm install
    ```
3.  **Start the server**:
    ```bash
    node app.js
    ```
4.  **Access the app**:
    Open `http://localhost:3000` in your browser.

---

## 🔒 Security & Privacy
*   **Session Based**: Your data stays within your current session.
*   **Safe Data Deletion**: Includes a "Danger Zone" to wipe all session data if needed.

Developed with ❤️ for financial freedom.
