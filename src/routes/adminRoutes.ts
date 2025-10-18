import express from "express";
import { protect } from "../middleware/utils/authMiddelware";
import { 
  registerTeacher, 
  loginTeacher,
  getTeacherProfile,
  updateTeacherProfile,
  changeTeacherPassword,
  getTeacherDashboard,
  getTeacherStudents
} from "../controllers/adminControllers";

const router = express.Router();

// Public routes
router.post("/register", registerTeacher);
router.post("/login", loginTeacher);

// Protected routes (require JWT authentication)
router.use(protect);

// Teacher profile management
router.get("/profile", getTeacherProfile);
router.put("/profile", updateTeacherProfile);
router.put("/change-password", changeTeacherPassword);
router.get("/dashboard", getTeacherDashboard);

// Student management
router.get("/students", getTeacherStudents);

export default router;


