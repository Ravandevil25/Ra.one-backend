import express from "express";
import { protect } from "../middleware/utils/authMiddelware";
import { 
  startBluetoothScan,
  processBluetoothScan,
  getAbsentStudents,
  markAbsentStudentsManually,
  getBluetoothAttendanceSummary
} from "../controllers/bluetoothAttendanceControllers";

const router = express.Router();

// All routes are protected (require JWT authentication)
router.use(protect);

// POST /api/bluetooth-attendance/start-scan → Start Bluetooth scanning for a classroom
router.post("/start-scan", startBluetoothScan);

// POST /api/bluetooth-attendance/process-scan → Process Bluetooth scan results and mark attendance
router.post("/process-scan", processBluetoothScan);

// GET /api/bluetooth-attendance/absent-students/:classCode → Get students who weren't detected via Bluetooth
router.get("/absent-students/:classCode", getAbsentStudents);

// POST /api/bluetooth-attendance/mark-absent → Manually mark absent students
router.post("/mark-absent", markAbsentStudentsManually);

// GET /api/bluetooth-attendance/summary/:classCode → Get Bluetooth attendance summary
router.get("/summary/:classCode", getBluetoothAttendanceSummary);

export default router;
