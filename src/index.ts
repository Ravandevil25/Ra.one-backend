import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import connectDB from "./config/db";

//Routes
import attendanceRoutes from "./routes/attendanceRoutes";
import userRoutes from "./routes/userRoutes";
import adminRoutes from "./routes/adminRoutes";
import bluetoothAttendanceRoutes from "./routes/bluetoothAttendanceRoutes";
import classRoutes from "./routes/classRoutes";

if(process.env.NODE_ENV !== "production") {
dotenv.config();
}

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Connect to MongoDB
connectDB();

// Routes
app.use("/api/attendance", attendanceRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/bluetooth-attendance", bluetoothAttendanceRoutes);
app.use("/api/class", classRoutes);

// Test route
app.get("/", (req, res) => {
  res.send("🚀 Smart Attendance Backend Running - All Systems Operational!");
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));