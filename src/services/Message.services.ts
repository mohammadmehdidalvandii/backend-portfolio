import { messageRepository } from "../repositories/Message.repository";
import { MessageDTO } from "../types/message";
import { AppError } from "../utils/AppError";

export const messageServices = {
    async createMessage(data:MessageDTO){
        const message = await messageRepository.create(data);
        return message
    },
    async getMessageById(id:string){
        const message = await messageRepository.findById(id);
        if(!message) throw new AppError(404, 'Message not found');
        return message
    },
    async getMessageAll(){
        const messages = await messageRepository.findAll();
        if(!messages) throw new AppError(400, 'messages do not exist.');
        return messages
    },
    async updateMessageById(id:string , data:Partial<MessageDTO>){
        const message = await messageRepository.findById(id);
        if(!message) throw new AppError(404, 'Message not found');
        return await messageRepository.update(id , data)
    },
    async deleteMessageById(id:string){
        const message = await messageRepository.findById(id);
        if(!message) throw new AppError(404, 'Message not found');
        await messageRepository.delete(id)
    }
}
