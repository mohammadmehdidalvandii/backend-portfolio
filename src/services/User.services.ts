import { userRepository } from "../repositories/User.repository";
import { comparePassword, generateToken, hashedPassword } from "../utils/Auth";
import { AppError } from "../utils/AppError";
import { LoginDTO, RegisterDTO } from "../validation/AuthValidation";

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores everything after 72 bytes

const assertPasswordPolicy = (password:string)=>{
    if(password.length < MIN_PASSWORD_LENGTH){
        throw new AppError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    if(Buffer.byteLength(password , 'utf8') > MAX_PASSWORD_BYTES){
        throw new AppError(400, `Password must be at most ${MAX_PASSWORD_BYTES} bytes`);
    }
};

// Bootstrap (empty users collection) creates the first ADMIN without a token.
// Afterwards only an authenticated ADMIN may register users; they get role USER.
const authorizeRegistration = async (callerId?:string):Promise<'ADMIN' | 'USER'>=>{
    const userCount = await userRepository.count();
    if(userCount === 0) return 'ADMIN';

    if(!callerId) throw new AppError(401, 'No token provided');

    const caller = await userRepository.findById(callerId);
    if(!caller) throw new AppError(401, 'Invalid or expired token');
    if(caller.role !== 'ADMIN') throw new AppError(403, 'Registration is closed');

    return 'USER';
};

export const userServices = {
    async create(data:RegisterDTO , callerId?:string){
        const {username , email , password} = data;

        const role = await authorizeRegistration(callerId);
        assertPasswordPolicy(password);

        const existingUser = await userRepository.findByEmail(email);
        if(existingUser) throw new AppError(409, 'User already exist ✅');

        const hashPassword = await  hashedPassword(password);
        const newUser = await userRepository.register({username , email , password:hashPassword , role})

        return {
            _id:newUser._id,
            username:newUser.username,
            email:newUser.email,
            role:newUser.role,
            createdAt:newUser.createdAt,
            updatedAt:newUser.updatedAt,
        };
    },
    async login(data:LoginDTO){
        const {email , password} = data
        const user =  await userRepository.findByEmail(email);
        if(!user || !user.password) throw new AppError(401, 'Invalid email or password ❌');

        const matchPassword = await comparePassword(password , user.password);
        if(!matchPassword) throw new AppError(401, 'Invalid email or password ❌');

        const token = generateToken({
            _id:user._id,
        });

        return {token}
    }
}
